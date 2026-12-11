---
id: faq.cant_sign_out
type: faq
kind: problem
title: Why can't I sign out?
questions:
  - Why can't I sign out?
  - Logout doesn't work
  - What does "Error while trying to logout" mean?
from: kb.task.sign_out
grounded_in: [message.home.error_while_trying_to_logout, action.home.button]
status: approved
---

## Answer

Signing out failed, so you stay signed in on the home screen and see "Error while trying to logout" [ref:message.home.error_while_trying_to_logout]. Tap **Try again** on the message [code:lib/ui/auth/logout/widgets/logout_button.dart:78], or tap the logout icon again [ref:action.home.button]. More is in [Sign out](../../kb/tasks/sign_out.md).
