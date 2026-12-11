---
id: faq.why_android_storage_permission
type: faq
kind: problem
title: Why does LocalSend ask for storage or install permission on Android?
questions:
  - Why does LocalSend ask for storage or install permission on Android?
  - Why does it say No permission when I pick a folder?
  - Why does it ask to install apps?
from: kb.permission.android_storage
grounded_in: [screen.no_permission, string.dialogs.noPermission.content, action.no_permission.general_close]
status: approved
---

## Answer

LocalSend asks for file and photo access when you pick a **Folder** or **Media**, to save received files on Android versions before 13, and for permission to install apps when you open a received app file.

If you refuse, picking can fail with **No permission** [ref:screen.no_permission]: "You have not granted the necessary permissions. Please grant them in the settings." [ref:string.dialogs.noPermission.content] Close it with **Close** [ref:action.no_permission.general_close], allow access in Android's settings for LocalSend, and pick again.

More is in [Android files, photos and install permissions](../../kb/permissions/android_storage.md).
