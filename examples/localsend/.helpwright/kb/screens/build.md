---
id: kb.screen.build
type: screen
title: Start-up error screen
summary: If LocalSend cannot start, it shows a read-only text with the app version and the technical error, which you can select and copy to report a problem.
area: Help
questions:
  - What is the text screen with an error when LocalSend won't open?
  - How do I report that LocalSend won't start?
grounded_in: [screen.build]
open_questions: []
status: draft
---

## What it's for

Show what went wrong when the app could not start.

## How to get here

It appears instead of the home screen when starting LocalSend fails [ref:screen.build].

## What's on it

A box with the text "LocalSend", the version and build number, then "Error:" and a technical description. You can select and copy the text, but not change it [code:lib/config/init_error.dart:66].

## Where it leads

Nowhere: the app is not usable until the problem is fixed. Copy the text when you report the problem.
