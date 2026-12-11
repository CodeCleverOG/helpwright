---
id: kb.task.sign_out
type: task
title: Sign out
summary: On the home screen, tap the logout icon at the top right to sign out and return to the sign-in screen.
questions:
  - How do I sign out?
  - How do I log out?
  - What happens to my search when I sign out?
  - What does "Error while trying to logout" mean?
grounded_in: [action.home.button, message.home.error_while_trying_to_logout]
open_questions: []
status: draft
---

## Goal

Sign out of the app.

## Steps

1. On the [Home screen](../screens/home.md), find the square button with a logout icon next to your profile picture [ref:action.home.button]. It shows once your account details have loaded.
2. Tap it. The app doesn't ask you to confirm.

## Result

You are signed out and the app takes you to the [Sign in screen](../screens/login.md) on its own [code:lib/ui/auth/logout/widgets/logout_button.dart:69]. The search you had in progress (continent, dates and guests) is cleared, so the search form starts empty next time [code:lib/ui/auth/logout/view_models/logout_viewmodel.dart:33]. Your saved trips are not deleted by signing out.

## If it doesn't work

- You see "Error while trying to logout" [ref:message.home.error_while_trying_to_logout] with a **Try again** button on the message [code:lib/ui/auth/logout/widgets/logout_button.dart:78]. You stay signed in on the home screen. Tap **Try again** on the message, or tap the logout icon again.
