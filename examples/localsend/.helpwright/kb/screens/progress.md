---
id: kb.screen.progress
type: screen
title: Transfer progress
summary: While files are being sent or received, the progress screen shows each file's status, the total progress, speed and remaining time, with Cancel while it runs and Done when it ends.
area: Transfers
questions:
  - How do I stop a transfer in progress?
  - What does Done (3) with a countdown mean?
  - How do I retry a file that failed?
  - How do I open a file I just received?
  - What does Saved in Photos mean?
  - What does the Advanced button on the progress screen show?
grounded_in: [string.progressPage.titleReceiving, string.progressPage.titleSending, screen.error, string.progressPage.savedToGallery, screen.cannot_open_file_title, string.progressPage.total.count, string.progressPage.total.size, string.progressPage.total.speed, action.progress.hide, action.progress.exit, string.dialogs.cancelSession.content, string.general.continueStr, string.progressPage.total.title.canceledReceiver, screen.progress]
open_questions: []
status: draft
---

## What it's for

Watch a transfer, cancel it, and open what you received.

## How to get here

It opens by itself when a transfer starts: on the sender after the receiver accepts, and on the receiver after **Accept** (or at once when **Quick Save** is on) ([Send files](../tasks/send_files.md), [Receive files](../tasks/receive_files.md)).

## What's on it

- The title: **Receiving files** [ref:string.progressPage.titleReceiving] or **Sending files** [ref:string.progressPage.titleSending].
- One row per file with its preview, name and size. While a file is moving it shows a progress bar; afterwards its status (for example finished, failed, skipped). A failed file shows an info icon that opens **Error** [ref:screen.error] with the reason. On the sending side a failed file also has a refresh (retry) button that sends that file again [code:lib/pages/progress_page.dart:440]. On the receiving side, a file that was saved to your photo library says **Saved in Photos** [ref:string.progressPage.savedToGallery].
- Tapping a received file opens it ([Open and manage received files](../tasks/open_received_files.md)). If it cannot be opened you see **Cannot open file** [ref:screen.cannot_open_file_title].
- A card at the bottom with **Files: … / …** [ref:string.progressPage.total.count] and **Size: … / …** [ref:string.progressPage.total.size], and **Speed: …/s** [ref:string.progressPage.total.speed] once it is known, plus the remaining time. Its **Advanced** [ref:action.progress.hide] button shows more detail and changes to **Hide**.
- A button that reads **Cancel** [ref:action.progress.exit] while files are moving, and **Done** when they have finished. With **Auto Finish** on, the button reads **Done (3)**, counting down, and the screen closes by itself when it reaches zero ([Receive settings](../settings/receive_settings.md)).

## Where it leads

- **Cancel** while files are moving asks first, in **Cancel files transfer**: "Do you really want to cancel the files transfer?" [ref:string.dialogs.cancelSession.content] with **Continue** [ref:string.general.continueStr] and **Cancel**. Cancelling stops the transfer and the other device sees that it was canceled ("Canceled by sender" or "Canceled by receiver" [ref:string.progressPage.total.title.canceledReceiver]).
- **Done**, or **Cancel** after it finished, closes the screen and returns you to the home screen without asking. If the transfer was started from [Receive files through a link](../tasks/receive_via_link.md), you return to that page.
- On devices that are not Android, the screen stays awake until the transfer finishes [code:lib/pages/progress_page.dart:79].
