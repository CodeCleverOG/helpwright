---
id: kb.screen.send
type: screen
title: Waiting for the receiver
summary: After you pick a device, the waiting screen shows the two devices and whether the other one accepted, declined or is busy.
area: Sending files
questions:
  - What does Waiting for response mean?
  - What does The recipient has rejected the request mean?
  - What does The recipient is busy with another request mean?
  - What does Too many attempts mean?
  - How do I cancel while waiting?
grounded_in: [action.send.verify_page_title, string.sendPage.calculatingChecksum, string.sendPage.waiting, string.sendPage.rejected, string.sendPage.busy, string.sendPage.tooManyAttempts, string.general.error, screen.error, action.send.general_cancel, string.general.close, screen.send]
open_questions: []
status: draft
---

## What it's for

Show what happens between choosing a device and the receiver answering.

## How to get here

Tap a nearby device (or another way of choosing a device) with a selection ready ([Send files](../tasks/send_files.md)). With **Multiple recipients** this screen opens only when you tap a device you already sent to ([Send modes](../concepts/send_modes.md)).

## What's on it

- Your device on top, an arrow, and the receiving device below, with a **Verify** [ref:action.send.verify_page_title] button ([Verify a device](verify.md)). **Verify** is greyed out when the receiver isn't using encryption (HTTP).
- A status line:
  - "Calculating checksum (… / …)" [ref:string.sendPage.calculatingChecksum] with a bar, while LocalSend prepares the files, only when **Create checksums when sending files** is on ([Send settings](../settings/send_settings.md));
  - "Waiting for response…" [ref:string.sendPage.waiting] until the receiver answers;
  - "The recipient has rejected the request." [ref:string.sendPage.rejected] when they declined;
  - "The recipient is busy with another request." [ref:string.sendPage.busy] when they are busy;
  - "Too many attempts" [ref:string.sendPage.tooManyAttempts] when a PIN was typed wrongly too often;
  - **Error** [ref:string.general.error] with an info icon opening **Error** [ref:screen.error] when something went wrong.
- A **Cancel** [ref:action.send.general_cancel] button while waiting. After an answer it reads **Close** [ref:string.general.close].

## Where it leads

When the receiver accepts, this screen is replaced by [Transfer progress](progress.md). **Cancel** or **Close** returns you to the home screen. Going back while waiting cancels the request [code:lib/pages/send_page.dart:90].
