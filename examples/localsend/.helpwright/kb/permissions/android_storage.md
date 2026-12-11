---
id: kb.permission.android_storage
type: permission
title: Android files, photos and install permissions
summary: On Android, LocalSend asks for access to files and photos when you pick them or save received files, and for permission to install apps when you open a received app file.
area: Permissions
questions:
  - Why does LocalSend ask for storage access on Android?
  - Why does LocalSend ask for permission to install apps?
  - What happens if I deny file access?
  - Why does it say No permission when I pick a folder?
grounded_in: [permission.android.read_external_storage, permission.android.write_external_storage, permission.android.read_media_images, permission.android.read_media_video, permission.android.access_media_location, permission.android.request_install_packages, screen.no_permission, string.dialogs.noPermission.content, action.no_permission.general_close]
open_questions:
  - Unknown which of the listed Android permissions each Android version actually shows, because the system decides.
status: draft
---

## Why the app asks

LocalSend lists these Android permissions: read external storage [ref:permission.android.read_external_storage], write external storage [ref:permission.android.write_external_storage], read photos [ref:permission.android.read_media_images], read videos [ref:permission.android.read_media_video], read the location stored in photos [ref:permission.android.access_media_location], and install packages [ref:permission.android.request_install_packages].

## When it asks

- Picking a **Folder**: storage access [code:lib/util/native/file_picker.dart:199].
- Picking **Media**: access to photos and videos, including where they were taken [code:lib/util/native/file_picker.dart:247].
- Accepting a transfer on Android versions before 13: storage access, so files can be saved [code:lib/provider/network/server/controller/receive_controller.dart:581].
- Opening a received app file (an installable file): permission to install apps [code:lib/util/native/open_file.dart:17].

## If you say no

Picking files or folders can fail with **No permission** [ref:screen.no_permission]: "You have not granted the necessary permissions. Please grant them in the settings." [ref:string.dialogs.noPermission.content] Close it with **Close** [ref:action.no_permission.general_close], allow access in Android's settings for LocalSend, and pick again.
