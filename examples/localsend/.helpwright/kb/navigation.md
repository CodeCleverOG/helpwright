---
id: kb.navigation
type: navigation
title: Moving around LocalSend
summary: LocalSend opens on the home screen with the Receive, Send and Settings tabs; everything else opens from a button on one of them and closes with the back button.
area: Navigation
questions:
  - How do I switch between Receive, Send and Settings?
  - Where does LocalSend open?
  - How do I go back?
  - Where is the history?
  - Where is the language setting?
grounded_in: []
open_questions: []
status: draft
---

## Where the app opens

On the home screen ([Home screen](screens/home.md)), on the **Receive** tab. If the app cannot start, it shows a screen with the error text instead ([Start-up error](screens/build.md)).

## Moving between parts

- The three tabs are a side bar on computers and tablets in a wide window and a bar at the bottom on phones [code:lib/pages/home_page.dart:130].
- From **Receive**: the history button leads to [Received files history](screens/receive_history.md); **Receive via link** to [Share via link and Receive via link](screens/web_share.md).
- From **Send**: [Review and edit your selection](screens/selected_files.md), [Favorite devices](screens/favorites.md), [Send tab](screens/send_tab.md)'s manual address and send-mode buttons ([Send to a device by its address](tasks/send_to_an_address.md), [Send modes](concepts/send_modes.md)), [Troubleshoot](screens/troubleshoot.md), and a device row, which starts a transfer ([Waiting for the receiver](screens/send.md), [Transfer progress](screens/progress.md)).
- From **Settings**: [Language](screens/language.md), [Network filter](screens/network_interfaces.md), [About](screens/about.md) and the other sub-pages ([Settings tab](screens/settings_tab.md)).
- An incoming request opens [An incoming transfer request](screens/receive.md) over whatever you are doing.

## Going back

Use the back button or gesture of your device, or the arrow in the app bar. Leaving the waiting screen cancels that send; leaving the incoming request declines it; leaving a link page stops the link ([Share via link and Receive via link](screens/web_share.md)).
