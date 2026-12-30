use axum::{
    extract::{ws::{Message, WebSocket, WebSocketUpgrade}, State},
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::{collections::{HashMap, HashSet}, env, net::SocketAddr, sync::Arc, time::{Duration, Instant}};
use tokio::{net::TcpListener, sync::{broadcast, RwLock}};
use tower_http::trace::TraceLayer;
use tracing::{info, warn};

const ROOM_TTL: Duration = Duration::from_secs(600);
const ROOM_CAPACITY: usize = 2;
const MESSAGE_LIMIT: usize = 16 * 1024;

#[derive(Clone)]
struct AppState {
    rooms: Arc<RwLock<HashMap<String, Room>>>,
}
struct Room {
    tx: broadcast::Sender<String>,
    created_at: Instant,
    host_peer: String,
    members: usize,
    pending: HashSet<String>,
}
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientMessage {
    Create { room: String, peer_id: String },
    Join { room: String, peer_id: String },
    Approve { room: String, peer_id: String, target_peer_id: String },
    Reject { room: String, peer_id: String, target_peer_id: String },
    Signal { room: String, peer_id: String, payload: serde_json::Value },
    Leave { room: String, peer_id: String },
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(env::var("RUST_LOG").unwrap_or_else(|_| "info".into()))
        .init();
    let state = AppState { rooms: Arc::new(RwLock::new(HashMap::new())) };
    let app = Router::new()
        .route("/health", get(health))
        .route("/ws", get(websocket))
        .layer(TraceLayer::new_for_http())
        .with_state(state);
    let addr: SocketAddr = env::var("BIND_ADDR")
        .unwrap_or_else(|_| "127.0.0.1:8787".into())
        .parse().expect("BIND_ADDR must be a valid socket address");
    let listener = TcpListener::bind(addr).await.expect("failed to bind signaling listener");
    info!("NEURO DESK signaling listening on {}", addr);
    axum::serve(listener, app).await.expect("signaling server failed");
}

async fn health() -> impl IntoResponse {
    (StatusCode::OK, Json(serde_json::json!({
        "service": "neurodesk-signaling",
        "status": "ok",
        "websocket": "/ws",
        "host_approval": true
    })))
}

async fn websocket(ws: WebSocketUpgrade, State(state): State<AppState>) -> impl IntoResponse {
    ws.max_message_size(MESSAGE_LIMIT).on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: AppState) {
    let (mut sender, mut receiver) = socket.split();
    let mut room_name: Option<String> = None;
    let mut peer_id: Option<String> = None;
    let mut room_rx: Option<broadcast::Receiver<String>> = None;
    let mut is_member = false;

    loop {
        tokio::select! {
            incoming = receiver.next() => {
                let Some(Ok(message)) = incoming else { break };
                let text = match message {
                    Message::Text(text) => text,
                    Message::Close(_) => break,
                    _ => continue,
                };
                let parsed: ClientMessage = match serde_json::from_str(text.as_str()) {
                    Ok(value) => value,
                    Err(_) => { send_error(&mut sender, "Invalid message").await; continue; }
                };
                match parsed {
                    ClientMessage::Create { room, peer_id: id } => {
                        if room_name.is_some() || !valid_room(&room) || !valid_peer(&id) {
                            send_error(&mut sender, "Invalid room, peer ID, or socket already assigned").await;
                            continue;
                        }
                        let mut rooms = state.rooms.write().await;
                        rooms.retain(|_, value| value.created_at.elapsed() < ROOM_TTL && value.members > 0);
                        if rooms.contains_key(&room) {
                            send_error(&mut sender, "Room already exists").await;
                            continue;
                        }
                        let (tx, rx) = broadcast::channel(32);
                        rooms.insert(room.clone(), Room {
                            tx, created_at: Instant::now(), host_peer: id.clone(),
                            members: 1, pending: HashSet::new()
                        });
                        room_name = Some(room.clone());
                        peer_id = Some(id.clone());
                        room_rx = Some(rx);
                        is_member = true;
                        send_json(&mut sender, serde_json::json!({"type":"created","room":room,"peer_id":id})).await;
                    }
                    ClientMessage::Join { room, peer_id: id } => {
                        if room_name.is_some() || !valid_room(&room) || !valid_peer(&id) {
                            send_error(&mut sender, "Invalid room, peer ID, or socket already assigned").await;
                            continue;
                        }
                        let mut rooms = state.rooms.write().await;
                        let Some(entry) = rooms.get_mut(&room) else {
                            send_error(&mut sender, "Room not found or expired").await;
                            continue;
                        };
                        if entry.created_at.elapsed() >= ROOM_TTL || entry.members >= ROOM_CAPACITY || !entry.pending.is_empty() {
                            send_error(&mut sender, "Room expired, full, or has a pending request").await;
                            continue;
                        }
                        if entry.host_peer == id {
                            send_error(&mut sender, "Host cannot join its own room").await;
                            continue;
                        }
                        entry.pending.insert(id.clone());
                        let tx = entry.tx.clone();
                        room_rx = Some(tx.subscribe());
                        room_name = Some(room.clone());
                        peer_id = Some(id.clone());
                        let request = serde_json::json!({"type":"join_requested","room":room,"peer_id":id});
                        let _ = tx.send(request.to_string());
                        send_json(&mut sender, serde_json::json!({"type":"pending_approval","room":room,"peer_id":id})).await;
                    }
                    ClientMessage::Approve { room, peer_id: id, target_peer_id } => {
                        let mut rooms = state.rooms.write().await;
                        let Some(entry) = rooms.get_mut(&room) else {
                            send_error(&mut sender, "Room not found").await; continue;
                        };
                        if entry.host_peer != id || !entry.pending.remove(&target_peer_id) {
                            send_error(&mut sender, "Only the host can approve a pending peer").await; continue;
                        }
                        entry.members += 1;
                        let tx = entry.tx.clone();
                        let approved = serde_json::json!({"type":"approved","room":room,"peer_id":target_peer_id});
                        let _ = tx.send(approved.to_string());
                        let joined = serde_json::json!({"type":"peer_joined","room":room,"peer_id":target_peer_id});
                        let _ = tx.send(joined.to_string());
                        send_json(&mut sender, serde_json::json!({"type":"approval_sent","room":room,"peer_id":target_peer_id})).await;
                    }
                    ClientMessage::Reject { room, peer_id: id, target_peer_id } => {
                        let rooms = state.rooms.read().await;
                        let Some(entry) = rooms.get(&room) else {
                            send_error(&mut sender, "Room not found").await; continue;
                        };
                        if entry.host_peer != id || !entry.pending.contains(&target_peer_id) {
                            send_error(&mut sender, "Only the host can reject a pending peer").await; continue;
                        }
                        let tx = entry.tx.clone();
                        let rejected = serde_json::json!({"type":"rejected","room":room,"peer_id":target_peer_id});
                        let _ = tx.send(rejected.to_string());
                        drop(rooms);
                        let mut rooms = state.rooms.write().await;
                        if let Some(entry) = rooms.get_mut(&room) { entry.pending.remove(&target_peer_id); }
                    }
                    ClientMessage::Signal { room, peer_id: id, payload } => {
                        if room_name.as_deref() != Some(room.as_str()) || peer_id.as_deref() != Some(id.as_str()) || !is_member {
                            send_error(&mut sender, "Peer is not an approved member of this room").await;
                            continue;
                        }
                        let rooms = state.rooms.read().await;
                        if let Some(entry) = rooms.get(&room) {
                            let envelope = serde_json::json!({"type":"signal","room":room,"peer_id":id,"payload":payload});
                            let _ = entry.tx.send(envelope.to_string());
                        } else { send_error(&mut sender, "Room no longer exists").await; }
                    }
                    ClientMessage::Leave { room, peer_id: id } => {
                        if room_name.as_deref() == Some(room.as_str()) && peer_id.as_deref() == Some(id.as_str()) { break; }
                    }
                }
            }
            outgoing = async {
                match room_rx.as_mut() {
                    Some(rx) => rx.recv().await.ok(),
                    None => std::future::pending().await,
                }
            } => {
                if let Some(payload) = outgoing {
                    if let Ok(value) = serde_json::from_str::<serde_json::Value>(&payload) {
                        if value.get("type").and_then(|v| v.as_str()) == Some("approved")
                            && value.get("peer_id").and_then(|v| v.as_str()) == peer_id.as_deref() {
                            is_member = true;
                        }
                    }
                    if sender.send(Message::Text(payload.into())).await.is_err() { break; }
                }
            }
        }
    }

    if let (Some(room), Some(id)) = (room_name, peer_id) {
        let mut rooms = state.rooms.write().await;
        if let Some(entry) = rooms.get_mut(&room) {
            if entry.host_peer == id {
                rooms.remove(&room);
            } else {
                entry.pending.remove(&id);
                if is_member { entry.members = entry.members.saturating_sub(1); }
                if entry.members == 0 { rooms.remove(&room); }
            }
        }
    }
    warn!("signaling socket closed");
}

fn valid_room(room: &str) -> bool {
    room.len() == 6 && room.bytes().all(|c| c.is_ascii_uppercase() || (b'2'..=b'9').contains(&c))
}
fn valid_peer(peer: &str) -> bool {
    !peer.is_empty() && peer.len() <= 80 && peer.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}
async fn send_error(sender: &mut futures_util::stream::SplitSink<WebSocket, Message>, message: &str) {
    send_json(sender, serde_json::json!({"type":"error","message":message})).await;
}
async fn send_json(sender: &mut futures_util::stream::SplitSink<WebSocket, Message>, value: serde_json::Value) {
    let _ = sender.send(Message::Text(value.to_string().into())).await;
}
