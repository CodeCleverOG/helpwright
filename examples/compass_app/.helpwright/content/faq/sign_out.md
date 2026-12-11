---
id: faq.sign_out
type: faq
kind: how_to
title: How do I sign out?
questions:
  - How do I sign out?
  - How do I log out?
  - Does signing out delete my trips?
from: kb.task.sign_out
grounded_in: [action.home.button]
status: approved
---

## Answer

1. On the home screen, tap the square button with a logout icon next to your profile picture [ref:action.home.button]. It shows once your account details have loaded.

The app signs you out at once, without asking you to confirm, and takes you to the sign-in screen [code:lib/ui/auth/logout/widgets/logout_button.dart:69]. Signing out clears the search you had in progress, so the search form starts empty next time [code:lib/ui/auth/logout/view_models/logout_viewmodel.dart:33]. Your saved trips are not deleted. More is in [Sign out](../../kb/tasks/sign_out.md).
