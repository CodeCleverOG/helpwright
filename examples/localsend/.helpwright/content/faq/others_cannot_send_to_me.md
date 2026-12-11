---
id: faq.others_cannot_send_to_me
type: faq
kind: problem
title: 'Why can''t other devices send files to me?'
questions:
  - 'Why can''t other devices send files to me?'
  - Why does the Receive tab say Offline?
  - Do I have to keep LocalSend open to receive?
from: kb.troubleshooting.others_cannot_send_to_me
grounded_in: [string.general.offline, string.settingsTab.network.server, string.settingsTab.general.minimizeToTray, string.settingsTab.receive.requirePin]
status: approved
---

## Answer

Check first whether the **Receive** tab says **Offline** [ref:string.general.offline]: then your receiving service is stopped. Start it with the play button next to **Server** [ref:string.settingsTab.network.server] on the **Settings** tab.

Other causes: LocalSend was closed (it keeps running only if **Minimize to the System Tray/Menu Bar when closing** [ref:string.settingsTab.general.minimizeToTray] is on), a firewall blocks it, you changed the port or encryption, you are already receiving, or you set **Require PIN** [ref:string.settingsTab.receive.requirePin] and the sender does not know it.

More is in [Other devices cannot send to me](../../kb/troubleshooting/others_cannot_send_to_me.md).
