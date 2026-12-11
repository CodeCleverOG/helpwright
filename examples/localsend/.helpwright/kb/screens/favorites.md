---
id: kb.screen.favorites
type: screen
title: Favorite devices
summary: Favorites lists the devices you saved, lets you send to one, edit it, delete it, or add a new one by address.
area: Sending files
questions:
  - How do I add a favorite device?
  - How do I edit or delete a favorite device?
  - Why do I get an error when I add a favorite?
  - What does a favorite do?
grounded_in: [string.dialogs.favoriteDialog.title, screen.favorites, string.dialogs.favoriteDialog.noFavorites, action.favorites.add_favorite, action.favorites.general_cancel]
open_questions: []
status: draft
---

## What it's for

Keep devices you send to often, so you can pick them from a list, and so LocalSend shows them under the name you gave.

## How to get here

On the **Send** tab, tap the heart button next to **Nearby devices** ("Favorites" [ref:string.dialogs.favoriteDialog.title]). The list opens as a dialog [ref:screen.favorites]. You can also add a nearby device from [Device details](device_details.md).

## What's on it

- The list of favorites, each with its name and address. Tapping one chooses it: the dialog closes and the transfer to that device starts ([Send files](../tasks/send_files.md)). Beside each is a button for editing it ([Add or edit a favorite](../tasks/add_a_favorite.md)).
- "No favorite devices yet." [ref:string.dialogs.favoriteDialog.noFavorites] when you have none.
- **Add** [ref:action.favorites.add_favorite] to add a new one, and **Cancel** [ref:action.favorites.general_cancel] to close the list.
- A favorite shows a check mark next to its name on the **Send** tab, and an incoming request from it shows the name you gave. **Quick Save for "Favorites"** accepts files from favorites without asking ([Receive settings](../settings/receive_settings.md)).

## Where it leads

**Add** and the edit button open the favorite form ([Add or edit a favorite](../tasks/add_a_favorite.md)).
