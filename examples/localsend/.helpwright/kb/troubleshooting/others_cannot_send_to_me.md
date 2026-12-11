---
id: kb.troubleshooting.others_cannot_send_to_me
type: troubleshooting
title: Other devices cannot send to me
summary: Check that the Receive tab does not say Offline, that LocalSend is running, and that your port, encryption and firewall match what the sender expects.
area: Troubleshooting
questions:
  - Why can't other people send files to my device?
  - Why does the Receive tab say Offline?
  - Why does the sender see me but nothing arrives?
  - Do I need to keep LocalSend open to receive?
  - Why is nothing received while LocalSend is in the tray?
grounded_in: [string.general.offline, string.settingsTab.network.server, string.settingsTab.general.minimizeToTray, string.settingsTab.receive.requirePin]
open_questions: []
status: draft
---

## What you see

The **Receive** tab shows **Offline** [ref:string.general.offline] instead of a number, or the sender says your device is missing, rejected, or never answers ([Home screen](../screens/home.md)).

## Why it happens

- The receiving service is stopped or failed to start. The **Settings** tab shows the **Server** [ref:string.settingsTab.network.server] line with "(Offline)" ([Device name and network settings](../settings/network.md)).
- LocalSend was closed. When you close the window with **Minimize to the System Tray/Menu Bar when closing** [ref:string.settingsTab.general.minimizeToTray] on, it keeps running; with it off, closing quits ([Desktop window and startup options](../settings/desktop_window.md)).
- A firewall blocks LocalSend ([Troubleshoot](../screens/troubleshoot.md)).
- You changed the port, encryption or multicast address, and the sender uses the defaults.
- You are already receiving: the sender sees "The recipient is busy with another request." ([Send files to a nearby device](../tasks/send_files.md)).
- You set **Require PIN** [ref:string.settingsTab.receive.requirePin] and the sender does not know it ([Receive settings](../settings/receive_settings.md)).

## How to fix it

1. Open the **Settings** tab, and under **Network** start or restart the server ([Device name and network settings](../settings/network.md)).
2. Make sure LocalSend is open, or in the tray.
3. Follow [Nearby devices stay empty or a device is missing](devices_cannot_find_each_other.md).
4. Ask the sender to use your address ([Send to a device by its address](../tasks/send_to_an_address.md)).
