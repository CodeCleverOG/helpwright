---
id: faq.cant_log_in
type: faq
kind: problem
title: Why can't I log in?
questions:
  - Why can't I log in?
  - Login doesn't work
  - What does "Error while trying to login" mean?
from: kb.task.sign_in
grounded_in: [message.login.error_while_trying_to_login, action.login.login]
status: approved
---

## Answer

Sign-in failed, so you stay on the sign-in screen and see "Error while trying to login" [ref:message.login.error_while_trying_to_login]. Check your email and your password, then tap **Try again** on the message [code:lib/ui/auth/login/widgets/login_screen.dart:103] or tap **Login** again [ref:action.login.login]. More is in [Sign in](../../kb/tasks/sign_in.md).
