---
id: kb.screen.login
type: screen
title: Sign in screen
summary: The sign-in screen has an email field, a password field and a Login button, and appears when you are signed out.
questions:
  - What is on the sign-in screen?
  - Why do the email and password fields already have text in them?
grounded_in: [screen.login, field.login.field, field.login.field_2, action.login.login]
open_questions:
  - "Unknown whether the app checks the email and password you type, because the app's screens do not show it."
status: draft
---

## What it's for

The sign-in screen lets you sign in so you can see and plan trips.

## How to get here

The app shows it whenever you are signed out: when you open the app, and right after you sign out [ref:screen.login]. You can't reach any other screen while signed out.

## What's on it

From top to bottom:

- A stack of tilted pictures at the top, for decoration [code:lib/ui/auth/login/widgets/login_screen.dart:58].
- An email field [ref:field.login.field]. It has no label. It starts filled with email@example.com [code:lib/ui/auth/login/widgets/login_screen.dart:24].
- A password field [ref:field.login.field_2]. It has no label, hides what you type, and starts filled with the word password [code:lib/ui/auth/login/widgets/login_screen.dart:27].
- The **Login** button [ref:action.login.login]. See [Sign in](../tasks/sign_in.md) for what happens when you tap it, including its error.

## Where it leads

When sign-in works, you go to the [Home screen](home.md).
