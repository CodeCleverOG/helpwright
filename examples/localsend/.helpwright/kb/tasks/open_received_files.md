---
id: kb.task.open_received_files
type: task
title: Open and manage received files
summary: Open the history from the Receive tab to open a file, show it in its folder, see its details, remove it from the list or clear the list.
area: Receiving files
questions:
  - How do I open a file I received?
  - Where did my received files go?
  - How do I clear the received files list?
  - Why does it say Cannot open file?
  - How do I read a message someone sent me?
grounded_in: [action.receive_history.open_folder, action.receive_history.delete_history, action.history_clear.delete, screen.history_clear, screen.cannot_open_file_title, string.dialogs.cannotOpenFile.content, action.cannot_open_file_title.general_close, string.receiveHistoryPage.empty]
open_questions: []
status: draft
---

## Goal

Find a file you got earlier, open it, or tidy the list.

## Steps

1. On the **Receive** tab, tap the history (clock) button at the top right ([Home screen](../screens/home.md)).
2. To open a file or message, tap its row, or use the menu on the row and choose **Open file** ([Received files history](../screens/receive_history.md)).
3. To see the file in its folder, use that menu and choose **Show in folder**, or tap **Open folder** [ref:action.receive_history.open_folder] to open the whole save folder (not on iPhone or iPad).
4. To see where it came from, choose **Information** in the menu: it shows the name, the path, the size, the sender and the time ([Received files history](../screens/receive_history.md)).
5. To remove one entry choose **Delete from history**. To remove all, tap **Delete history** [ref:action.receive_history.delete_history] and confirm with **Delete** [ref:action.history_clear.delete] in **Clear history** [ref:screen.history_clear].

## Result

Removing entries only clears the list. History entries appear only while **Save to history** is on ([Receive settings](../settings/receive_settings.md)). While a transfer is running you can also tap a received file on [Transfer progress](../screens/progress.md) to open it.

## If it doesn't work

- **Cannot open file** [ref:screen.cannot_open_file_title]: 'Could not open "…". Has this file been moved, renamed or deleted?' [ref:string.dialogs.cannotOpenFile.content] Check the **Path:** in **Information**. Close it with **Close** [ref:action.cannot_open_file_title.general_close].
- An empty list says "The history is empty." [ref:string.receiveHistoryPage.empty]: nothing was received, or **Save to history** was off.
