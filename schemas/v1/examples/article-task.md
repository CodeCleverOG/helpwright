---
id: task.reset-password
type: task
title: Reset your password
summary: Request a reset link from the sign-in screen, then set a new password from the email.
feature: auth
questions:
  - How do I reset my password?
  - I forgot my password
  - Can't log in, forgot password
keywords: [password, login, locked out, forgot]
audience: { auth: signed_out }
platforms: [ios, android]
applies_to: ">=2.1.0"
deep_link: shoply://login/forgot-password
steps:
  - do: "On the **{title:screen.login}** screen, tap **{label:action.login.forgot_password}**."
    ref: action.login.forgot_password
  - do: "Enter your email in **{label:field.forgot_password.email}**."
    ref: field.forgot_password.email
  - do: "Tap **{label:action.forgot_password.send}**."
    ref: action.forgot_password.send
    result: "{text:message.reset_email_sent}"
  - do: Open the email and follow the link to choose a new password.
    ref: null
grounded_in:
  - { ref: action.forgot_password.send, meaning: eafe4bf4, text: d4a8d49b }
  - { ref: action.login.forgot_password, meaning: c4de9000, text: bbe43b45 }
  - { ref: field.forgot_password.email, meaning: 4ab39e3a, text: 5681850c }
  - { ref: message.reset_email_sent, meaning: dc6b9fb7, text: 1f1be94f }
  - { ref: screen.login, meaning: 759090ad, text: 0f521a75 }
status: approved
reviewed: { by: sam, at: 2026-11-04 }
---

If the email doesn't arrive within a few minutes, check your spam folder.
