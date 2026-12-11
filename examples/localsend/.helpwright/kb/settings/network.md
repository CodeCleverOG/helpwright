---
id: kb.setting.network
type: setting
title: Device name and network settings
summary: Under Network on the Settings tab you start, restart or stop LocalSend's receiving service, rename your device, and with advanced settings change its type, model, port, networks, discovery time, encryption and multicast address.
area: Settings
questions:
  - How do I change my device name?
  - How do I start, stop or restart the server?
  - What does Restart the server to apply the settings mean?
  - Why can't other devices see me after I changed the port?
  - How do I turn encryption off?
  - What is the multicast address?
  - What is the discovery timeout?
grounded_in: [string.settingsTab.network.title, string.settingsTab.network.server, string.general.start, string.general.restart, string.general.stop, string.settingsTab.network.needRestart, string.settingsTab.network.alias, screen.network_alias, string.settingsTab.network.generateRandomAlias, string.settingsTab.network.useSystemName, string.settingsTab.network.deviceType, string.settingsTab.network.deviceModel, string.settingsTab.network.port, string.settingsTab.network.portWarning, string.settingsTab.network.network, string.settingsTab.network.discoveryTimeout, string.settingsTab.network.encryption, screen.encryption_disabled_notice_title, string.dialogs.encryptionDisabledNotice.content, string.settingsTab.network.multicastGroup, string.settingsTab.network.multicastGroupWarning, string.general.offline]
open_questions: []
status: draft
---

## What it changes

How other devices see and reach your device.

## Where to find it

**Settings** tab, **Network** [ref:string.settingsTab.network.title] section ([Settings tab](../screens/settings_tab.md)). Items marked advanced appear only when **Advanced settings** is ticked.

## Options

- **Server** [ref:string.settingsTab.network.server]: while the service is not running the label adds "(Offline)", and a play button ("Start" [ref:string.general.start]) starts it. While it runs, a refresh button ("Restart" [ref:string.general.restart]) restarts it and a stop button ("Stop" [ref:string.general.stop]) stops it. Stopping it means other devices cannot send to you and the **Receive** tab shows **Offline** [ref:string.general.offline]. If starting or restarting fails, the reason is shown at the bottom of the screen. Restarting keeps your name and port unless they cannot be used.
- "Restart the server to apply the settings!" [ref:string.settingsTab.network.needRestart] appears in orange when your device name, port or encryption differ from what is running. Restart to apply them.
- **Device name** [ref:string.settingsTab.network.alias]: tap it to open **Device name** [ref:screen.network_alias]. Two buttons help: one picks a random name ("Generate random alias" [ref:string.settingsTab.network.generateRandomAlias]) and one uses your device's own name ("Use system name" [ref:string.settingsTab.network.useSystemName]). The name cannot be empty; **Confirm** is greyed out while it is. Cancel leaves it as it was.
- **Device type** [ref:string.settingsTab.network.deviceType] and **Device model** [ref:string.settingsTab.network.deviceModel] (advanced): what other devices show for you. The model is a text field.
- **Port** [ref:string.settingsTab.network.port] (advanced): the port LocalSend uses. When it is not the default, a grey note says "You might not be detected by other devices because you are using a custom port. (default: …)" [ref:string.settingsTab.network.portWarning].
- **Network** [ref:string.settingsTab.network.network] (advanced): **All** or **Filtered**; opens [Network filter](../screens/network_interfaces.md).
- **Discovery Timeout** [ref:string.settingsTab.network.discoveryTimeout] (advanced): a number you can type.
- **Encryption** [ref:string.settingsTab.network.encryption] (advanced): a switch, on at the start [code:lib/provider/persistence_provider.dart:497]. Turning it off shows **Encryption disabled** [ref:screen.encryption_disabled_notice_title]: "Communication now takes place via the unencrypted HTTP protocol. To use HTTPS protocol, enable encryption again." [ref:string.dialogs.encryptionDisabledNotice.content]
- **Multicast address** [ref:string.settingsTab.network.multicastGroup] (advanced): when it is not the default, a note says "You might not be detected by other devices because you are using a custom multicast address. (default: …)" [ref:string.settingsTab.network.multicastGroupWarning].

Other devices must use the same port, multicast address and encryption setting as you to find each other ([Devices can't find each other](../troubleshooting/devices_cannot_find_each_other.md)).
