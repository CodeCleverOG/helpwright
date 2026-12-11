---
id: kb.setting.desktop_window
type: setting
title: Desktop window and startup options
summary: On computers the General section also offers always on top, remembering the window position, minimising to the tray, starting with the computer, a context-menu entry on Windows and software rendering on Linux.
area: Settings
questions:
  - How do I keep LocalSend on top of other windows?
  - How do I make LocalSend start when I log in?
  - How do I make LocalSend stay in the tray when I close the window?
  - How do I add LocalSend to the right-click menu on Windows?
  - What can I do if the LocalSend window stays blank on Linux?
  - Why don't I see Always on top?
grounded_in: [string.settingsTab.general.alwaysOnTop, string.settingsTab.general.alwaysOnTopUnavailable, string.settingsTab.general.saveWindowPlacementWindows, string.settingsTab.general.saveWindowPlacement, string.settingsTab.general.minimizeToTray, string.tray.open, string.tray.close, string.settingsTab.general.launchAtStartup, string.settingsTab.general.launchMinimized, string.settingsTab.general.showInContextMenu, string.settingsTab.general.softwareRendering, string.settingsTab.general.softwareRenderingDescription]
open_questions: []
status: draft
---

## What it changes

How LocalSend's window behaves on Windows, macOS and Linux. None of these appear on phones and tablets.

## Where to find it

**Settings** tab, **General** section ([Settings tab](../screens/settings_tab.md)). Some need **Advanced settings** turned on.

## Options

- **Always on top** [ref:string.settingsTab.general.alwaysOnTop]: keeps the window above others. Under Wayland on Linux it is greyed out with "Not supported on Wayland" [ref:string.settingsTab.general.alwaysOnTopUnavailable].
- **Save window position after exit** (Windows) [ref:string.settingsTab.general.saveWindowPlacementWindows] or **Save window position after quit** (other systems) [ref:string.settingsTab.general.saveWindowPlacement]: advanced; not under Wayland.
- **Minimize to the System Tray/Menu Bar when closing** [ref:string.settingsTab.general.minimizeToTray]: only where the system has a tray; it starts off [code:lib/provider/persistence_provider.dart:489]. Closing the window then keeps LocalSend running so you can still receive. In the tray menu, **Open** [ref:string.tray.open] shows the window and **Quit LocalSend** (**Exit** on Windows) [ref:string.tray.close] closes it.
- **Autostart after login** [ref:string.settingsTab.general.launchAtStartup]: starts LocalSend when you log in. Once it is on, **Autostart: Start hidden** [ref:string.settingsTab.general.launchMinimized] appears and starts it without showing the window. A switch only changes if the system accepts the change.
- **Show LocalSend in context menu** [ref:string.settingsTab.general.showInContextMenu]: Windows only, advanced.
- **Software rendering** [ref:string.settingsTab.general.softwareRendering]: Linux only, advanced. "Use if the window stays blank, glitches or closes on start. Takes effect after a restart." [ref:string.settingsTab.general.softwareRenderingDescription]
