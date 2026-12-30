# NEURO DESK — Platform Capability Matrix

Planning baseline only. Verify every feature on supported OS versions and devices before release.

| Capability | Windows | macOS | Linux | Android | iOS |
|---|---|---|---|---|---|
| Installable app | Yes | Yes | Yes | Yes | Yes, Apple signing/distribution |
| Device identity | Yes | Yes | Yes | Yes | Yes |
| LAN discovery | Yes | Yes | Yes | Yes, local network access | Yes, Local Network permission |
| P2P file transfer | Yes | Yes | Yes | Yes, file/storage permissions | Yes, app/file-provider constraints |
| Clipboard sync | Yes | Yes | Desktop dependent | Foreground/OEM restrictions | Restricted; no unrestricted background access |
| Screen sharing | Yes | Screen Recording permission | X11/Wayland differences | MediaProjection consent | User-initiated ReplayKit broadcast |
| System-wide remote input | Possible with native APIs and permissions | Accessibility permission and OS limits | X11/Wayland differences | Restricted, sensitive accessibility APIs | No unrestricted system-wide remote input |
| Background presence | Yes | Yes | Session dependent | Foreground service/battery policy | Strict background execution limits |

## Notes
- Windows UAC secure desktop and lock screen are not ordinary remote-control surfaces.
- macOS requires Screen Recording and Accessibility permissions when those features are used.
- Linux capture/input differs between X11 and Wayland; portals may be required.
- Android screen capture requires user-approved MediaProjection; background behavior varies by OEM.
- iOS ReplayKit supports user-initiated broadcast workflows. Do not promise unrestricted system-wide input or arbitrary background operation.
- Negotiate capabilities between peers; hide or label unsupported actions rather than displaying nonfunctional controls.
