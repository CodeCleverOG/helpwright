---
id: kb.task.sign_in
type: task
title: Sign in
summary: On the sign-in screen, enter your email and password and tap Login to reach the home screen.
questions:
  - How do I sign in?
  - Why can't I log in?
  - What does "Error while trying to login" mean?
  - Why are the email and password already filled in?
grounded_in: [action.login.login, message.login.error_while_trying_to_login]
open_questions:
  - "Unknown whether the app checks the email and password, or accepts any, because the app's screens do not show it."
status: draft
---

## Goal

Sign in so you can see your trips and plan new ones.

## Steps

1. On the [Sign in screen](../screens/login.md), which the app shows when you are signed out, check the email field and the password field. Both start filled in with example details (email@example.com and password) [code:lib/ui/auth/login/widgets/login_screen.dart:24].
2. Change them to your own email and password if you need to.
3. Tap **Login** [ref:action.login.login].

## Result

You go to the [Home screen](../screens/home.md) [ref:action.login.login].

## If it doesn't work

- You see "Error while trying to login" [ref:message.login.error_while_trying_to_login] with a **Try again** button on the message [code:lib/ui/auth/login/widgets/login_screen.dart:103]. Sign-in failed and you stay on the sign-in screen. Check your email and password, then tap **Try again** or **Login**.
