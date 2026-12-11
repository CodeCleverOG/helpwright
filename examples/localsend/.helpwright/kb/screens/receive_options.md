---
id: kb.screen.receive_options
type: screen
title: Receive options
summary: Options, opened from an incoming request, lets you change the save folder, the gallery choice and which of the incoming files to take, and rename them.
area: Receiving files
questions:
  - How do I choose which files to receive from a request?
  - How do I rename incoming files before saving?
  - How do I change where received files are saved for one transfer?
  - What are Quick Actions?
  - Why did Save media to gallery turn itself off?
grounded_in: [action.receive.receive_options_page_title, string.receiveOptionsPage.destination, string.receiveOptionsPage.appDirectory, string.receiveOptionsPage.saveToGallery, string.lit.on, string.general.off, string.receiveOptionsPage.saveToGalleryOff, string.general.files, screen.quick_actions, screen.file_name_input, string.sanitization.invalid, action.quick_actions.general_confirm, action.quick_actions.general_cancel, message.file_name_input.sanitization_empty, message.file_name_input.invalid, action.file_name_input.general_confirm, screen.receive_options]
open_questions: []
status: draft
---

## What it's for

Adjust this one transfer before you accept it. The changes apply only to this request.

## How to get here

On an incoming request, tap **Options** [ref:action.receive.receive_options_page_title] ([An incoming transfer request](receive.md)).

## What's on it

- **Save to folder** [ref:string.receiveOptionsPage.destination]: on desktop and Android the folder files will go to, with a pencil button to pick another folder for this transfer. On devices where LocalSend chooses the place itself it shows "(LocalSend folder)" [ref:string.receiveOptionsPage.appDirectory].
- **Save media to gallery** [ref:string.receiveOptionsPage.saveToGallery], only on devices that have a photo gallery: a choice of **On** [ref:string.lit.on] or **Off** [ref:string.general.off]. It starts as your setting ([Receive settings](../settings/receive_settings.md)). If the transfer includes folders it is turned off for you and says "Turned off automatically because there are folders." [ref:string.receiveOptionsPage.saveToGalleryOff].
- **Files** [ref:string.general.files]: two icon buttons, a lightbulb (**Quick Actions** [ref:screen.quick_actions]) and an undo arrow ("Undo changes") that restores every file and every name as the sender had them.
- One row per incoming file with its icon, the name it will be saved under, and a status: **Skipped**, **Unchanged** or **Renamed**. A pencil button opens **Enter file name** [ref:screen.file_name_input] to rename that file, and a checkbox decides whether the file is taken at all. An unticked file is skipped and is not saved. The pencil is greyed out for a skipped file.

### Quick Actions

**Quick Actions** [ref:screen.quick_actions] renames every file at once, with a choice between **Counter** and **Random**. **Counter** numbers them 1, 2, 3 …, with an optional **Prefix**, **Pad with zeros** (04 instead of 4) and **Sort alphabetically beforehand (A-Z)**, and shows an example. **Random** gives each file a random name. A prefix with characters a file name cannot have shows "Filename contains invalid characters" [ref:string.sanitization.invalid] and cannot be confirmed. **Confirm** [ref:action.quick_actions.general_confirm] applies it, **Cancel** [ref:action.quick_actions.general_cancel] closes it.

### Enter file name

**Enter file name** [ref:screen.file_name_input] shows the original name and a box with the current one. A blank name is refused with "Filename cannot be empty" [ref:message.file_name_input.sanitization_empty], and a name with characters that are not allowed with "Filename contains invalid characters" [ref:message.file_name_input.invalid]. If you leave out the file's extension, LocalSend adds the original one back [code:lib/widget/dialogs/file_name_input_dialog.dart:60]. **Confirm** [ref:action.file_name_input.general_confirm] saves the new name.

## Where it leads

Back returns to the request. Nothing you set here is kept for later transfers.
