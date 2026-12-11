---
id: faq.browser_certificate_warning
type: faq
kind: problem
title: Why does the browser say the link is not safe?
questions:
  - Why does the browser say the link is not safe?
  - Why does the browser warn about a certificate?
from: kb.task.share_via_link
grounded_in: [string.webSharePage.encryption, string.webSharePage.encryptionHint]
status: approved
---

## Answer

With **Encryption** [ref:string.webSharePage.encryption] ticked, the link uses a certificate that LocalSend made itself, and browsers warn about it. The page says: "LocalSend uses a self-signed certificate. You need to accept it in your browser." [ref:string.webSharePage.encryptionHint] Accept it in the browser to continue.

More is in [Share files with someone who doesn't have LocalSend](../../kb/tasks/share_via_link.md).
