---
id: kb.task.receive_files
type: task
title: Receive files from another device
summary: Keep LocalSend open on the Receive tab; when someone sends you files, a request screen appears and you tap Accept or Decline.
area: Receiving files
questions:
  - How do I receive a file from another phone or computer?
  - What do I need to do for someone to be able to send me files?
  - How do I decline files someone sent me?
  - Do I have to open LocalSend to receive?
  - Where are the files saved?
  - How do I accept files without being asked every time?
  - Can I choose a different folder for one transfer?
grounded_in: [string.general.offline, string.receivePage.subTitle, action.receive.verify_page_title, action.receive.receive_options_page_title, action.receive.accept, action.receive.decline, action.progress.exit, string.settingsTab.receive.destination, string.receivePage.canceled, string.receiveTab.title]
open_questions: []
status: draft
---

## Goal

Accept what another LocalSend device sends you.

## Before you start

LocalSend must be running and not show **Offline** [ref:string.general.offline] on the **Receive** [ref:string.receiveTab.title] tab. If another device cannot find you, see [Other devices cannot send to me](../troubleshooting/others_cannot_send_to_me.md). On desktop, LocalSend may sit in the system tray: a request brings the window back ([An incoming transfer request](../screens/receive.md)).

## Steps

1. The sender picks your device. On your screen the request appears ([An incoming transfer request](../screens/receive.md)): the sender's name and "wants to send you a file" [ref:string.receivePage.subTitle] (or the same with the number of files).
2. Optional: tap **Verify** [ref:action.receive.verify_page_title] to check the sender ([Verify a device](../screens/verify.md)), or **Options** [ref:action.receive.receive_options_page_title] to choose the folder, untick files you don't want and rename them ([Receive options](../screens/receive_options.md)).
3. Tap **Accept** [ref:action.receive.accept], or **Decline** [ref:action.receive.decline].
4. Watch [Transfer progress](../screens/progress.md). Tap **Done** [ref:action.progress.exit] when it finishes.

## Result

The files are saved in your **Save to folder** [ref:string.settingsTab.receive.destination] (the Downloads folder by default; on phones that choose the place themselves, the app's own folder), and each one is added to the history ([Received files history](../screens/receive_history.md)). Photos and videos go to the photo gallery when **Save media to gallery** is on. With **Quick Save** on, requests are accepted and saved without asking ([Receive settings](../settings/receive_settings.md)).

## If it doesn't work

- "The sender has canceled the request." [ref:string.receivePage.canceled]: the sender stopped before you answered. Tap **Close** and ask them to send again.
- You declined by mistake (or went back, which also declines): ask the sender to send again.
- **Accept** is greyed out: every file is unticked in **Options**. Tick at least one.
- The folder choice: see [Open and manage received files](open_received_files.md).
