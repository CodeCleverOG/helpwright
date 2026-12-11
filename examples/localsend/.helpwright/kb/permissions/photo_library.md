---
id: kb.permission.photo_library
type: permission
title: Photo library permission
summary: On iPhone, iPad and Mac, LocalSend asks to read photos so you can pick some to send, and to add received photos and videos to your library.
area: Permissions
questions:
  - Why does LocalSend ask for access to my photos?
  - What happens if I don't allow photo access?
  - Why are received photos saved to my photo library?
  - How do I send photos from my iPhone?
grounded_in: [string.lit.the_app_needs_photo_library_access_so_that_the_user_can_select_photos_to_share, permission.ios.photo_library, permission.macos.photo_library, string.lit.the_app_saves_received_media_to_the_photo_library, permission.ios.photo_library_add, permission.macos.photo_library_add, screen.no_permission, string.dialogs.noPermission.content, action.no_permission.general_close]
open_questions: []
status: draft
---

## Why the app asks

- To pick photos to send: "The app needs photo library access so that the user can select photos to share." [ref:string.lit.the_app_needs_photo_library_access_so_that_the_user_can_select_photos_to_share] on iPhone and iPad [ref:permission.ios.photo_library] and Mac [ref:permission.macos.photo_library].
- To save what you receive: "The app saves received media to the photo library." [ref:string.lit.the_app_saves_received_media_to_the_photo_library] on iPhone and iPad [ref:permission.ios.photo_library_add] and Mac [ref:permission.macos.photo_library_add].

## When it asks

When you choose **Media** on the **Send** tab ([Send tab](../screens/send_tab.md)), and when photos or videos are received with **Save media to gallery** on ([Receive settings](../settings/receive_settings.md)).

## If you say no

If LocalSend cannot read the files you pick, it shows **No permission** [ref:screen.no_permission]: "You have not granted the necessary permissions. Please grant them in the settings." [ref:string.dialogs.noPermission.content] with a **Close** button [ref:action.no_permission.general_close]. Allow photo access in your device's settings, then try again. You can still send files and folders with **File** and **Folder**.
