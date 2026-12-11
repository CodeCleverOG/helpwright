---
id: kb.screen.web_share
type: screen
title: Share via link and Receive via link
summary: This screen starts a small web server so that a browser on another device can download your files or upload files to you, and shows the link, a QR code, requests, and the encryption, auto-accept and PIN choices.
area: Sharing by link
questions:
  - What is the link on the Share via link screen?
  - How do I show the link as a QR code?
  - What does the Encryption checkbox do on this screen?
  - Why does my browser warn about a certificate?
  - What does Automatically accept requests do?
  - Why does it say An error occurred while starting the server?
grounded_in: [screen.web_share, string.webReceivePage.title, action.home.receive_tab_link, string.webSharePage.loading, string.webSharePage.stopping, string.webSharePage.error, string.webSharePage.openLink, action.web_share.button, message.web_share.copied_to_clipboard, action.web_share.button_2, screen.qr, action.web_share.button_3, screen.zoom, string.webSharePage.requests, string.general.accepted, string.webSharePage.noRequests, string.webSharePage.encryption, string.webSharePage.encryptionHint, string.webSharePage.autoAccept, string.webSharePage.requirePin, screen.pin, string.webSharePage.pinHint]
open_questions: []
status: draft
---

## What it's for

Send to, or receive from, a device that does not have LocalSend. The title is **Share via link** [ref:screen.web_share] when you are offering files, and **Receive via link** [ref:string.webReceivePage.title] when you are letting someone upload to you. The steps are in [Share files through a link](../tasks/share_via_link.md) and [Receive files through a link](../tasks/receive_via_link.md).

## How to get here

- To share: on the **Send** tab, pick **Share via link** in the send mode menu with files selected ([Send modes](../concepts/send_modes.md)).
- To receive: on the **Receive** tab, tap **Receive via link** [ref:action.home.receive_tab_link] ([Home screen](home.md)).

## What's on it

- While it starts, "Starting server…" [ref:string.webSharePage.loading]; while it stops, "Stopping server…" [ref:string.webSharePage.stopping]. If it fails: "An error occurred while starting the server." [ref:string.webSharePage.error] with the reason below it.
- "Open this link in your browser:" or, with several network addresses, "Open one of these links in your browser:" [ref:string.webSharePage.openLink], and one link per address, each beginning with `http` or, with encryption on, `https`. Next to each link are three small icons:
  - a copy icon [ref:action.web_share.button] copies the link and shows "Copied to Clipboard" [ref:message.web_share.copied_to_clipboard] (desktop only);
  - a QR code icon [ref:action.web_share.button_2] opens **QR Code** [ref:screen.qr] with the code to scan; if a PIN is set, the code includes it;
  - a screen icon [ref:action.web_share.button_3] opens the link in very large letters (**URL** [ref:screen.zoom]) to read from across the room.
- When sharing files: **Requests** [ref:string.webSharePage.requests]. Each browser that asks for the files appears with its name and address. A pending one has a cross (decline) and a check (accept) button; an accepted one says **Accepted** [ref:string.general.accepted]. "No requests yet." [ref:string.webSharePage.noRequests] until someone asks.
- **Encryption** [ref:string.webSharePage.encryption] checkbox. It starts off. Turning it on restarts the server with secure links (`https`) and adds the warning "LocalSend uses a self-signed certificate. You need to accept it in your browser." [ref:string.webSharePage.encryptionHint]
- **Automatically accept requests** [ref:string.webSharePage.autoAccept] checkbox.
- **Require PIN** [ref:string.webSharePage.requirePin] checkbox. Turning it on opens **Enter PIN** [ref:screen.pin] with a random six-character code already filled in, which you can change. When a PIN is set, a line shows "The PIN is …" [ref:string.webSharePage.pinHint] with the code.

## Where it leads

Going back stops the web server and returns your device to its normal settings; while it stops you see "Stopping server…" and cannot leave [code:lib/pages/web_share_page.dart:102]. When a browser uploads something to you here, the request arrives on [An incoming transfer request](receive.md).
