---
id: kb.task.share_via_link
type: task
title: Share files with someone who doesn't have LocalSend
summary: Select files, choose Share via link in the send mode menu, and give the other person the link or QR code to open in their browser; you accept their request.
area: Sharing by link
questions:
  - How do I send a file to a device that doesn't have LocalSend?
  - How do I share files with a link?
  - How do I make a QR code for the link?
  - How do I require a PIN for the link?
  - How do I accept someone's download request?
  - Why does the browser say the connection is not private?
grounded_in: [string.sendTab.sendMode, string.sendTab.sendModes.link, screen.web_share, string.webSharePage.openLink, screen.qr, screen.zoom, string.webSharePage.requests, string.webSharePage.autoAccept, string.webSharePage.requirePin, screen.pin, string.webSharePage.encryption, string.general.accepted, string.webSharePage.error, string.webSharePage.encryptionHint]
open_questions: []
status: draft
---

## Goal

Let a phone or computer without LocalSend download your files from a web page on your network.

## Before you start

Both devices must be on the same network. Select the files first ([Send files to a nearby device](send_files.md)).

## Steps

1. On the **Send** tab, tap the gear button next to **Nearby devices** (its hint is "Send mode" [ref:string.sendTab.sendMode]) and choose **Share via link** [ref:string.sendTab.sendModes.link] ([Send modes](../concepts/send_modes.md)). If nothing is selected yet, LocalSend first asks what to add [code:lib/pages/tabs/send_tab_vm.dart:124].
2. On **Share via link** [ref:screen.web_share], wait until "Starting server…" is gone. The link (or one link per network address) appears under "Open this link in your browser:" [ref:string.webSharePage.openLink].
3. Give the link to the other person: they type it in a browser, or scan the **QR Code** [ref:screen.qr] you open with the QR icon next to the link, or you open it in very large letters with the screen icon next to the link (**URL** [ref:screen.zoom]).
4. When they open the link, their request appears under **Requests** [ref:string.webSharePage.requests]. Tap the check button to accept it (the cross declines), unless **Automatically accept requests** [ref:string.webSharePage.autoAccept] is ticked.
5. Optional, before giving out the link: tick **Require PIN** [ref:string.webSharePage.requirePin], confirm the PIN in **Enter PIN** [ref:screen.pin], and tell the PIN to the other person (the QR code already includes it). Tick **Encryption** [ref:string.webSharePage.encryption] for secure links.

## Result

An accepted request shows **Accepted** [ref:string.general.accepted] and the other person's browser downloads the files.

## If it doesn't work

- "An error occurred while starting the server." [ref:string.webSharePage.error]: the server could not start; go back and try again.
- With **Encryption** on, the browser warns about the certificate: "LocalSend uses a self-signed certificate. You need to accept it in your browser." [ref:string.webSharePage.encryptionHint] Accept it in the browser to continue.
- Going back stops sharing: the link no longer works ([Share via link and Receive via link](../screens/web_share.md)).
- **Automatically accept requests in "Share via link" mode** in the advanced **Send** settings makes this checkbox start ticked ([Send settings](../settings/send_settings.md)).
