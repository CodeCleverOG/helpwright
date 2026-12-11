---
id: kb.task.send_a_message
type: task
title: Send a text or what is on your clipboard
summary: On the Send tab, choose Text to type a message, or Paste to send the text, picture or file you copied, then send it like any other selection.
area: Sending files
questions:
  - How do I send a text message to another device?
  - How do I send a link to another device?
  - How do I send something I copied?
  - Why does Paste say there is nothing in the clipboard?
  - How do I change the text before sending?
grounded_in: [string.sendTab.title, string.sendTab.picker.text, string.sendTab.picker.clipboard, screen.message_input, action.message_input.general_confirm, action.message_input.general_cancel, action.home.general_edit, string.sendTab.nearbyDevices, string.receivePage.subTitleMessage, string.receivePage.subTitleLink, string.general.noItemInClipboard]
open_questions: []
status: draft
---

## Goal

Send a piece of text (a note or a link) or whatever you copied, instead of a file.

## Steps

1. On the **Send** [ref:string.sendTab.title] tab, tap **Text** [ref:string.sendTab.picker.text] to type, or **Paste** [ref:string.sendTab.picker.clipboard] to use what you copied ([Send tab](../screens/send_tab.md)).
2. If you chose **Text**, type your message in **Type message** [ref:screen.message_input] and tap **Confirm** [ref:action.message_input.general_confirm] (or **Cancel** [ref:action.message_input.general_cancel] to stop).
3. The message appears in your selection like a file. To change it, tap **Edit** [ref:action.home.general_edit] and then the pencil next to the message ([Review and edit your selection](../screens/selected_files.md)).
4. Tap a device under **Nearby devices** [ref:string.sendTab.nearbyDevices], as in [Send files to a nearby device](send_files.md).

## Result

The receiver sees "sent you a message:" [ref:string.receivePage.subTitleMessage], or "sent you a link:" [ref:string.receivePage.subTitleLink] when the text is a web address, with the text and **Copy** (and **Open** for a link) ([An incoming transfer request](../screens/receive.md)). A received message is saved to the history unless **Save to history** is off.

**Paste** sends copied text as a message; if there is no text, it sends a copied picture (saved as a picture named "clipboard" with the date and time), or copied files [code:lib/util/native/file_picker.dart:296].

## If it doesn't work

- **Paste** shows "No items in Clipboard." [ref:string.general.noItemInClipboard] at the bottom of the screen when you have copied nothing LocalSend can send.
