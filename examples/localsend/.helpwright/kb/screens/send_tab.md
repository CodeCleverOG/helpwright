---
id: kb.screen.send_tab
type: screen
title: Send tab
summary: On the Send tab you pick what to send, see the devices nearby, and choose how to send.
area: Sending files
questions:
  - What are the buttons under Selection on the Send tab?
  - What do the four small buttons next to Nearby devices do?
  - Why is the Send tab empty of devices?
  - Why does the search button ask me to pick a network?
  - What does the Add button do when I already picked files?
grounded_in: [string.sendTab.title, string.sendTab.selection.title, string.sendTab.picker.file, string.sendTab.picker.folder, string.sendTab.picker.media, string.sendTab.picker.text, string.sendTab.picker.clipboard, string.sendTab.picker.app, string.sendTab.selection.files, string.sendTab.selection.size, action.home.general_edit, action.home.add, screen.add_file_title, string.sendTab.nearbyDevices, string.sendTab.scan, string.sendTab.manualSending, string.dialogs.favoriteDialog.title, string.sendTab.sendMode, string.sendTab.sendModeHelp, screen.send_mode_help, string.lit.https, string.lit.http, string.lit.webrtc, action.home.troubleshoot_page_title, string.sendTab.help, string.sendTab.shareIntentInfo]
open_questions: []
status: draft
---

## What it's for

The **Send** [ref:string.sendTab.title] tab is where you choose files, text or folders and the device to send them to. The steps are in [Send files](../tasks/send_files.md).

## How to get here

Open LocalSend and tap the **Send** tab ([Home screen](home.md)).

## What's on it

- **Selection** [ref:string.sendTab.selection.title]. While nothing is selected, a row of big buttons lets you pick what to add: **File** [ref:string.sendTab.picker.file], **Folder** [ref:string.sendTab.picker.folder], **Media** [ref:string.sendTab.picker.media], **Text** [ref:string.sendTab.picker.text], **Paste** [ref:string.sendTab.picker.clipboard] and **App** [ref:string.sendTab.picker.app]. Which buttons you see depends on the device [code:lib/util/native/file_picker.dart:58]:
  - iPhone and iPad: **Media**, **Text**, **Paste**, **File**, **Folder**. No **App**.
  - Android: **File**, **Media**, **Paste**, **Text**, **Folder**, **App**.
  - Desktop: **File**, **Folder**, **Text**, **Paste**. No **Media** and no **App**.
- Once you picked something, the buttons are replaced by a card titled **Selection** with **Files: …** [ref:string.sendTab.selection.files] (how many items) and **Size: …** [ref:string.sendTab.selection.size] (their total size), a row of previews, an **Edit** [ref:action.home.general_edit] button ([Review and edit your selection](selected_files.md)), an **Add** [ref:action.home.add] button, and a close (x) button at the top right of the card that clears the whole selection at once.
- **Add** opens the list **Add to selection** [ref:screen.add_file_title] with the same choices (a dialog on desktop, a panel from the bottom on phones). On a device with only one choice, **Add** goes straight to it [code:lib/pages/tabs/send_tab.dart:144].
- **Nearby devices** [ref:string.sendTab.nearbyDevices] with four icon buttons next to it:
  - a circular-arrows button to search again (its hint is "Search devices" [ref:string.sendTab.scan]). It clears the list and looks again. When your device has more than three network addresses, it first asks which network to scan [code:lib/pages/tabs/send_tab.dart:331];
  - a pointer button for "Manual sending" [ref:string.sendTab.manualSending] ([Send to a device by address](../tasks/send_to_an_address.md));
  - a heart button for "Favorites" [ref:string.dialogs.favoriteDialog.title] ([Favorite devices](favorites.md));
  - a gear button for "Send mode" [ref:string.sendTab.sendMode], with **Single recipient**, **Multiple recipients**, **Share via link** and **Explanation** [ref:string.sendTab.sendModeHelp], which opens a dialog **Send modes** [ref:screen.send_mode_help] explaining each ([Send modes](../concepts/send_modes.md)).
- The list of devices found nearby. Each shows its name (with a check mark when it is one of your favorites), a badge **HTTPS** [ref:string.lit.https], **HTTP** [ref:string.lit.http] or **WebRTC** [ref:string.lit.webrtc], and the device model when it has one. While nothing has been found, a faded placeholder row is shown. Tapping a device sends your selection to it. An info (i) button on the row opens [Device details](device_details.md).
- A **Troubleshoot** [ref:action.home.troubleshoot_page_title] button opening [Troubleshoot](troubleshoot.md).
- A grey hint under it: "Please ensure that the desired target is also on the same Wi-Fi network." [ref:string.sendTab.help]. On phones that support sharing from other apps, a second hint alternates with it: 'You can also use the "Share" feature of your mobile device to select files more easily.' [ref:string.sendTab.shareIntentInfo].

## Where it leads

- Tapping a device starts the transfer ([Send files](../tasks/send_files.md)).
- In **Multiple recipients** mode each device in the list shows its progress or status itself (see [Send modes](../concepts/send_modes.md)).
