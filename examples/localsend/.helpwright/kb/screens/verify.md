---
id: kb.screen.verify
type: screen
title: Verify a device
summary: Verify shows a pattern of icons or a line of text that both devices should show identically, so you know you are talking to the right device.
area: Security
questions:
  - What is the Verify button for?
  - How do I check that I'm sending to the right device?
  - Why is Verify greyed out?
  - What are the icons on the Verify screen?
grounded_in: [screen.verify, action.verify.icons, action.verify.verify_page_text, screen.verify_icons, screen.verify_verify_page_text, string.verifyPage.question]
open_questions: []
status: draft
---

## What it's for

Confirm that the device on the other side is really the one you mean, before you send or accept files.

## How to get here

Tap **Verify** on an incoming request ([An incoming transfer request](receive.md)), on the waiting screen ([Waiting for the receiver](send.md)) or on [Device details](device_details.md). **Verify** is greyed out for a device that is not using encryption.

## What's on it

- The title **Verify** [ref:screen.verify] and a switch between **Icons** [ref:action.verify.icons] and **Text** [ref:action.verify.verify_page_text]. **Icons** shows a grid of small pictures [ref:screen.verify_icons]; **Text** shows a line of characters you can select [ref:screen.verify_verify_page_text].
- The question "Does it look the same on the other device?" [ref:string.verifyPage.question]

## Where it leads

Open **Verify** on both devices and compare. If they differ, do not send or accept. Back returns to where you came from.
