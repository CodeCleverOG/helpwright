---
id: kb.setting.send_settings
type: setting
title: Send settings (advanced)
summary: With Advanced settings on, the Send section has two switches, one for accepting link requests automatically and one for creating checksums when sending files.
area: Settings
questions:
  - How do I make Share via link accept requests automatically?
  - What does Create checksums when sending files do?
  - Where is the Send section in the settings?
grounded_in: [string.settingsTab.send.title, string.settingsTab.send.shareViaLinkAutoAccept, string.settingsTab.send.createChecksums]
open_questions: []
status: draft
---

## What it changes

How sending and sharing by link behave. The section is hidden until **Advanced settings** is ticked ([Settings tab](../screens/settings_tab.md)).

## Where to find it

**Settings** tab, **Send** [ref:string.settingsTab.send.title] section.

## Options

- **Automatically accept requests in "Share via link" mode** [ref:string.settingsTab.send.shareViaLinkAutoAccept]: starts off. When on, the **Automatically accept requests** checkbox on [Share via link and Receive via link](../screens/web_share.md) starts ticked [code:lib/provider/network/server/controller/send_controller.dart:79].
- **Create checksums when sending files** [ref:string.settingsTab.send.createChecksums]: starts off [code:lib/provider/persistence_provider.dart:400]. When on, LocalSend calculates a checksum of each file before sending, which shows "Calculating checksum (… / …)" on the waiting screen ([Waiting for the receiver](../screens/send.md)).
