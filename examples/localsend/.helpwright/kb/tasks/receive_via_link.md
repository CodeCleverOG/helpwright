---
id: kb.task.receive_via_link
type: task
title: Receive files from someone who doesn't have LocalSend
summary: On the Receive tab, tap Receive via link and give the person your link; they upload files from their browser and you accept them.
area: Sharing by link
questions:
  - How do I receive a file from a device that doesn't have LocalSend?
  - How do I let someone upload files to my phone from their browser?
  - Can I require a PIN for uploads?
  - How do I accept uploads automatically?
grounded_in: [string.receiveTab.title, action.home.receive_tab_link, string.webReceivePage.title, string.webSharePage.requirePin, string.webSharePage.autoAccept, string.webSharePage.error]
open_questions: []
status: draft
---

## Goal

Let a person with only a web browser send you files.

## Steps

1. On the **Receive** [ref:string.receiveTab.title] tab, tap **Receive via link** [ref:action.home.receive_tab_link] ([Home screen](../screens/home.md)).
2. On **Receive via link** [ref:string.webReceivePage.title], wait for the link to appear and give it (or its QR code) to the other person ([Share via link and Receive via link](../screens/web_share.md)).
3. Optional: tick **Require PIN** [ref:string.webSharePage.requirePin]. If you already use **Require PIN** in the **Receive** settings, that PIN is used at first. Tick **Automatically accept requests** [ref:string.webSharePage.autoAccept] to take uploads without asking; LocalSend remembers this choice for the next time you use this page [code:lib/pages/web_share_page.dart:357].
4. When they upload, [An incoming transfer request](../screens/receive.md) appears, as for any other request, unless uploads are accepted automatically.

## Result

The files arrive as in [Receive files](receive_files.md), and show up in your history. Going back from the link page stops it and your device returns to its normal settings.

## If it doesn't work

- "An error occurred while starting the server." [ref:string.webSharePage.error]: go back and open the page again.
- Quick Save is separate: automatic accepting for this page is the **Automatically accept requests** checkbox, not **Quick Save** ([Receive settings](../settings/receive_settings.md)).
