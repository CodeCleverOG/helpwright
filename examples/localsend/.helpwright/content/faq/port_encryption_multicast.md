---
id: faq.port_encryption_multicast
type: faq
kind: meaning
title: What do port, encryption and multicast address change?
questions:
  - What do port, encryption and multicast address change?
  - How do I turn encryption off?
  - Why can other devices not see me after I changed the port?
  - What is the discovery timeout?
from: kb.setting.network
grounded_in: [string.settingsTab.network.port, string.settingsTab.network.multicastGroup, string.settingsTab.network.encryption, string.settingsTab.network.portWarning, screen.encryption_disabled_notice_title, string.dialogs.encryptionDisabledNotice.content, string.settingsTab.network.discoveryTimeout]
status: approved
---

## Answer

They are advanced network options on the **Settings** tab; turn on **Advanced settings** to see them. Other devices have to use the same **Port** [ref:string.settingsTab.network.port], **Multicast address** [ref:string.settingsTab.network.multicastGroup] and **Encryption** [ref:string.settingsTab.network.encryption] to find you.

- With a custom port, LocalSend warns: "You might not be detected by other devices because you are using a custom port. (default: …)" [ref:string.settingsTab.network.portWarning].
- Turning **Encryption** off shows **Encryption disabled** [ref:screen.encryption_disabled_notice_title]: "Communication now takes place via the unencrypted HTTP protocol. To use HTTPS protocol, enable encryption again." [ref:string.dialogs.encryptionDisabledNotice.content]
- **Discovery Timeout** [ref:string.settingsTab.network.discoveryTimeout] is a number you can type.

More is in [Device name and network settings](../../kb/settings/network.md).
