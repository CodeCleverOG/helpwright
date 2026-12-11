---
id: kb.setting.receive_settings
type: setting
title: Receive settings
summary: Under Receive on the Settings tab you choose automatic accepting (Quick Save), a PIN, the save folder, saving to the gallery, auto-closing the progress screen, history and checksum checks.
area: Settings
questions:
  - How do I accept files automatically?
  - How do I accept files only from my favorite devices?
  - How do I change the folder where received files are saved?
  - How do I protect receiving with a PIN?
  - What is Auto Finish?
  - How do I stop LocalSend keeping a history of received files?
  - Why are my received photos not in my gallery?
  - Why can't I choose a save folder?
grounded_in: [string.settingsTab.receive.title, string.settingsTab.receive.quickSave, screen.quick_save_notice_title, string.dialogs.quickSaveNotice.content, string.settingsTab.receive.quickSaveFromFavorites, string.settingsTab.receive.requirePin, screen.pin, string.settingsTab.receive.destination, string.settingsTab.receive.downloads, string.settingsTab.receive.saveToGallery, string.settingsTab.receive.autoFinish, string.settingsTab.receive.saveToHistory, string.settingsTab.receive.verifyChecksums, string.settingsTab.title, action.pin.general_confirm]
open_questions: []
status: draft
---

## What it changes

How LocalSend treats incoming files.

## Where to find it

**Settings** [ref:string.settingsTab.title] tab, **Receive** [ref:string.settingsTab.receive.title] section ([Settings tab](../screens/settings_tab.md)).

## Options

- **Quick Save** [ref:string.settingsTab.receive.quickSave]: accept every incoming file request without asking. It starts off. Turning it on shows **Quick Save** [ref:screen.quick_save_notice_title], "File requests are now accepted automatically. Be aware that everyone on the local network can send you files." [ref:string.dialogs.quickSaveNotice.content] (a dialog on computers, a panel on phones) and turns **Quick Save for "Favorites"** off. Messages (text and links) are not accepted this way; they still show the request screen [code:lib/provider/network/server/controller/receive_controller.dart:137].
- **Quick Save for "Favorites"** [ref:string.settingsTab.receive.quickSaveFromFavorites]: accept requests without asking only when the sender is one of your favorites ([Favorite devices](../screens/favorites.md)). On a new install this one is already turned on [code:lib/provider/persistence_provider.dart:461]. Turning it on shows a notice and turns **Quick Save** off. You can have only one of the two on.
- **Require PIN** [ref:string.settingsTab.receive.requirePin]: a switch. Turning it on asks for a PIN in **Enter PIN** [ref:screen.pin] (type it and tap **Confirm** [ref:action.pin.general_confirm]); senders then have to type that PIN. Turning it off removes the PIN. If the receiving service is running it is restarted for the change to apply.
- **Save to folder** [ref:string.settingsTab.receive.destination]: only on computers and Android. The button shows the folder or "(Downloads)" [ref:string.settingsTab.receive.downloads]. Tap it to pick another folder; tap it again while a folder is chosen and it goes back to the Downloads folder [code:lib/pages/tabs/settings_tab.dart:229].
- **Save media to gallery** [ref:string.settingsTab.receive.saveToGallery]: only on devices with a photo gallery; it starts on. Photos and videos go to the gallery instead of the folder. A single transfer can override it in [Receive options](../screens/receive_options.md), and it is off for transfers that include folders.
- **Auto Finish** [ref:string.settingsTab.receive.autoFinish]: starts off. When on, the progress screen closes itself three seconds after the transfer finishes ([Transfer progress](../screens/progress.md)).
- **Save to history** [ref:string.settingsTab.receive.saveToHistory]: starts on. When off, new transfers are not added to [Received files history](../screens/receive_history.md); entries already there stay.
- **Verify checksums when receiving files** [ref:string.settingsTab.receive.verifyChecksums]: advanced; starts on. Turning it changes how files are checked; if the receiving service is running it is restarted.
