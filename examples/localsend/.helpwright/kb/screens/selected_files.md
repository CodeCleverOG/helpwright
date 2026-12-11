---
id: kb.screen.selected_files
type: screen
title: Review and edit your selection
summary: The Selection screen lists the files and texts you picked, lets you edit a typed message, remove items or clear everything.
area: Sending files
questions:
  - How do I remove one file from what I'm about to send?
  - How do I edit the text I want to send?
  - How do I clear everything I selected?
  - Can I open a file in my selection?
grounded_in: [action.home.general_edit, screen.selected_files, string.sendTab.selection.files, string.sendTab.selection.size, action.selected_files.delete_all, screen.cannot_open_file_title, string.dialogs.cannotOpenFile.content, screen.message_input, action.message_input.general_confirm, action.message_input.general_cancel]
open_questions: []
status: draft
---

## What it's for

See and change what you are about to send before you choose a device.

## How to get here

On the **Send** tab, tap **Edit** [ref:action.home.general_edit] on the **Selection** card ([Send tab](send_tab.md)).

## What's on it

- The title **Selection** [ref:screen.selected_files], then **Files: …** [ref:string.sendTab.selection.files] and **Size: …** [ref:string.sendTab.selection.size].
- A **Delete all** [ref:action.selected_files.delete_all] button. It clears the whole selection at once, without asking, and takes you back to the home screen.
- One card per item, with a preview, its name and size. A typed message shows its first words in quotes instead of a name.
  - Tapping the card opens the file when it is a file on your device. If it cannot be opened you see **Cannot open file** [ref:screen.cannot_open_file_title], which says the file may have been moved, renamed or deleted [ref:string.dialogs.cannotOpenFile.content].
  - A pencil button, only on messages, opens **Type message** [ref:screen.message_input] to change the text. **Confirm** [ref:action.message_input.general_confirm] saves it, **Cancel** [ref:action.message_input.general_cancel] leaves it as it was.
  - A bin button removes just that item at once. Removing the last item takes you back to the home screen.

## Where it leads

Back returns to the **Send** tab with your selection as you left it.
