---
id: kb.concept.send_modes
type: concept
title: Send modes
summary: Single recipient, Multiple recipients and Share via link decide who receives your selection and whether it is cleared afterwards.
area: Sending files
questions:
  - What is the difference between Single recipient and Multiple recipients?
  - What does the send mode button do?
  - Why did my selection disappear after sending?
  - How do I send the same files to several devices?
grounded_in: [string.sendTab.sendMode, string.sendTab.sendModes.single, string.sendTab.sendModes.multiple, string.sendTab.sendModes.link, string.sendTab.sendModeHelp, screen.send_mode_help, action.send_mode_help.general_close, string.dialogs.sendModeHelp.single, string.dialogs.sendModeHelp.multiple, string.dialogs.sendModeHelp.link]
open_questions: []
status: draft
---

## What it means

The send mode is chosen with the gear button next to **Nearby devices** on the **Send** tab, whose hint is "Send mode" [ref:string.sendTab.sendMode]. The menu has **Single recipient** [ref:string.sendTab.sendModes.single], **Multiple recipients** [ref:string.sendTab.sendModes.multiple], **Share via link** [ref:string.sendTab.sendModes.link] and **Explanation** [ref:string.sendTab.sendModeHelp]; a check mark shows the current mode. **Explanation** opens **Send modes** [ref:screen.send_mode_help] with a **Close** button [ref:action.send_mode_help.general_close] and the text:

- **Single recipient**: "Sends files to one recipient. Selection will be cleared after finished files transfer." [ref:string.dialogs.sendModeHelp.single]
- **Multiple recipients**: "Sends files to multiple recipients. Selection will not be cleared after finished files transfer." [ref:string.dialogs.sendModeHelp.multiple]
- **Share via link**: "Recipients who do not have LocalSend installed can download the selected files by opening the link in their browser." [ref:string.dialogs.sendModeHelp.link]

## Where you meet it

- In **Single recipient** (the starting mode) tapping a device sends your selection to it and opens the waiting and progress screens ([Send files to a nearby device](../tasks/send_files.md)).
- In **Multiple recipients**, each device row shows its own status or progress bar, and tapping a device you already sent to reopens its waiting or progress screen. The transfers run in the background while you pick other devices.
- **Share via link** opens a web page instead ([Share files with someone who doesn't have LocalSend](../tasks/share_via_link.md)). Choosing it does not change the mode that is checked.
- Choosing a mode other than **Multiple recipients** also closes any earlier sessions in the list [code:lib/pages/tabs/send_tab_vm.dart:141]. The choice is remembered.
