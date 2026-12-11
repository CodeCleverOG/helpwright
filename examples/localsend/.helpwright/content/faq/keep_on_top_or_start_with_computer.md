---
id: faq.keep_on_top_or_start_with_computer
type: faq
kind: how_to
title: How do I keep LocalSend running in the tray or start it with my computer?
questions:
  - How do I keep LocalSend running in the tray or start it with my computer?
  - How do I keep LocalSend on top of other windows?
  - How do I add LocalSend to the right-click menu on Windows?
  - Why is the Always on top option greyed out?
  - What if the window stays blank on Linux?
from: kb.setting.desktop_window
grounded_in: [string.settingsTab.general.minimizeToTray, string.settingsTab.general.launchAtStartup, string.settingsTab.general.launchMinimized, string.settingsTab.general.alwaysOnTop, string.settingsTab.general.alwaysOnTopUnavailable, string.settingsTab.general.showInContextMenu, string.settingsTab.general.softwareRendering]
status: approved
---

## Answer

These options are only on computers, in the **General** section of the **Settings** tab.

- **Minimize to the System Tray/Menu Bar when closing** [ref:string.settingsTab.general.minimizeToTray] keeps LocalSend running when you close the window, so you can still receive.
- **Autostart after login** [ref:string.settingsTab.general.launchAtStartup] starts it when you log in; then **Autostart: Start hidden** [ref:string.settingsTab.general.launchMinimized] starts it without the window.
- **Always on top** [ref:string.settingsTab.general.alwaysOnTop] is greyed out under Wayland on Linux: "Not supported on Wayland" [ref:string.settingsTab.general.alwaysOnTopUnavailable].
- On Windows, with **Advanced settings** on, **Show LocalSend in context menu** [ref:string.settingsTab.general.showInContextMenu] adds the right-click entry.
- On Linux, with **Advanced settings** on, **Software rendering** [ref:string.settingsTab.general.softwareRendering] helps if the window stays blank; it takes effect after a restart.

More is in [Desktop window and startup options](../../kb/settings/desktop_window.md).
