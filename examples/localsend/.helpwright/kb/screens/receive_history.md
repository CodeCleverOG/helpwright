---
id: kb.screen.receive_history
type: screen
title: Received files history
summary: History lists what you received, with Open folder, Delete history and a menu on each entry to open it, show it in its folder, see its details or remove it.
area: Receiving files
questions:
  - Where can I see files I received earlier?
  - How do I clear my history?
  - How do I open the folder where received files are saved?
  - Why is my history empty?
  - How do I delete one entry from the history?
  - Where did a text message I received go?
grounded_in: [screen.receive_history, action.receive_history.open_folder, action.receive_history.delete_history, screen.history_clear, string.dialogs.historyClearDialog.content, string.receiveHistoryPage.empty, screen.cannot_open_file_title, screen.file_info, string.dialogs.fileInfo.fileName, string.dialogs.fileInfo.path, string.dialogs.fileInfo.size, string.dialogs.fileInfo.sender, string.dialogs.fileInfo.time, action.file_info.general_close]
open_questions: []
status: draft
---

## What it's for

See everything you received and open it again.

## How to get here

On the **Receive** tab, tap the history (clock) button at the top right ([Home screen](home.md)).

## What's on it

- The title **History** [ref:screen.receive_history].
- **Open folder** [ref:action.receive_history.open_folder]: opens the folder where received files are saved (your **Save to folder** choice, or the default folder). It is greyed out on iPhone and iPad.
- **Delete history** [ref:action.receive_history.delete_history]: asks first in **Clear history** [ref:screen.history_clear] ("Do you really want to delete the entire history?" [ref:string.dialogs.historyClearDialog.content]) and then deletes every entry. It is greyed out while the history is empty.
- "The history is empty." [ref:string.receiveHistoryPage.empty] when nothing is recorded.
- One row per file or message with its name, the time, its size and the sender's name. Tapping a file row opens the file; tapping a message row shows the message. If the file cannot be opened you see **Cannot open file** [ref:screen.cannot_open_file_title].
- A menu on each row with **Open file**, **Show in folder**, **Information** and **Delete from history**. **Information** opens **File information** [ref:screen.file_info] showing **File name:** [ref:string.dialogs.fileInfo.fileName], **Path:** [ref:string.dialogs.fileInfo.path], **Size:** [ref:string.dialogs.fileInfo.size], **Sender:** [ref:string.dialogs.fileInfo.sender] and **Time:** [ref:string.dialogs.fileInfo.time], with **Close** [ref:action.file_info.general_close]. **Delete from history** removes that entry at once, without asking. A message has no file, so it has no **Open file**.

## Where it leads

Entries appear only while **Save to history** is on ([Receive settings](../settings/receive_settings.md)).
