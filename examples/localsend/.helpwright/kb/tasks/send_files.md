---
id: kb.task.send_files
type: task
title: Send files to a nearby device
summary: On the Send tab, pick files, folders, photos, text or an app, then tap a device in the Nearby devices list and wait for the receiver to accept.
area: Sending files
questions:
  - How do I send a file to another device?
  - How do I send a whole folder?
  - How do I send photos and videos?
  - Can I drag files into LocalSend to send them?
  - Why doesn't the device I want to send to show up?
  - How do I send to several devices at once?
  - Can I send files again to the same device?
grounded_in: [string.sendTab.title, string.sendTab.selection.title, string.sendTab.picker.file, string.sendTab.picker.folder, string.sendTab.picker.media, action.home.add, action.home.general_edit, string.sendTab.nearbyDevices, string.sendPage.waiting, screen.pin, action.pin.general_confirm, string.web.invalidPin, string.sendPage.tooManyAttempts, action.progress.exit, screen.add_file_title, string.sendPage.rejected, string.sendPage.busy, string.general.error, screen.error, action.error.general_close]
open_questions: []
status: draft
---

## Goal

Send one or more files, folders or photos to another device that runs LocalSend on the same network.

## Before you start

- Both devices need LocalSend open and be on the same Wi-Fi network ([Send tab](../screens/send_tab.md)).
- The receiver must have **Offline** gone from the top of their **Receive** tab ([Home screen](../screens/home.md)).

## Steps

1. On the **Send** [ref:string.sendTab.title] tab, under **Selection** [ref:string.sendTab.selection.title], tap what you want to send: **File** [ref:string.sendTab.picker.file], **Folder** [ref:string.sendTab.picker.folder], **Media** [ref:string.sendTab.picker.media] (photos and videos), **Text** or **Paste** (see [Send a text or the clipboard](send_a_message.md)), or **App** on Android. Which choices exist depends on your device (see [Send tab](../screens/send_tab.md)). On a computer you can instead drag files or folders onto the LocalSend window [code:lib/pages/home_page.dart:68], which adds them and opens the **Send** tab.
2. Choose the items in the picker that opens. The **Selection** card shows how many items and their size. To add more, tap **Add** [ref:action.home.add]; to remove some, tap **Edit** [ref:action.home.general_edit] ([Review and edit your selection](../screens/selected_files.md)).
3. Under **Nearby devices** [ref:string.sendTab.nearbyDevices], tap the device you want. If the list is empty or the device is missing, tap the circular-arrows button to search again.
4. Wait on the screen that opens. It says "Waiting for response…" [ref:string.sendPage.waiting] until the receiver accepts ([Waiting for the receiver](../screens/send.md)).
5. If the receiver has set a PIN, **Enter PIN** [ref:screen.pin] appears; type the PIN and tap **Confirm** [ref:action.pin.general_confirm]. A wrong PIN shows "Invalid PIN" [ref:string.web.invalidPin] and asks again, and after too many tries you see "Too many attempts" [ref:string.sendPage.tooManyAttempts].

## Result

When the receiver accepts, you see [Transfer progress](../screens/progress.md) with each file's progress, then **Done** [ref:action.progress.exit] when they finish. With **Single recipient** (the default), your selection is cleared after the files are sent; with **Multiple recipients** it stays so you can send it again ([Send modes](../concepts/send_modes.md)).

If you tap a device while nothing is selected, LocalSend first opens **Add to selection** [ref:screen.add_file_title]; if you then choose nothing, nothing is sent [code:lib/pages/tabs/send_tab_vm.dart:156].

## If it doesn't work

- "The recipient has rejected the request." [ref:string.sendPage.rejected]: the receiver tapped **Decline**, or closed the request. Ask them to accept, then send again.
- "The recipient is busy with another request." [ref:string.sendPage.busy]: the receiver is already in a transfer. Wait and try again.
- "Too many attempts" [ref:string.sendPage.tooManyAttempts]: a PIN was entered wrongly too often. Ask the receiver for the PIN and send again.
- **Error** [ref:string.general.error] with an info icon on the waiting screen: tap the icon to read the reason in **Error** [ref:screen.error], with **Close** [ref:action.error.general_close].
- The device never shows up: see [Devices can't find each other](../troubleshooting/devices_cannot_find_each_other.md), or send by address ([Send to a device by address](send_to_an_address.md)).
- If a single file fails during a transfer, its row shows a failed status; tap the retry button on that row to send it again ([Transfer progress](../screens/progress.md)).
