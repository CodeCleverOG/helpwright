---
id: kb.task.add_a_favorite
type: task
title: Add, edit or delete a favorite device
summary: Open Favorites with the heart button on the Send tab, tap Add and enter the device's address, or add a nearby device from its details screen.
area: Sending files
questions:
  - How do I add a device to my favorites?
  - How do I rename a favorite device?
  - How do I delete a favorite?
  - Why can't I add a favorite?
  - What does the port error in the favorite form mean?
grounded_in: [action.favorites.add_favorite, action.device_details.favorite, string.dialogs.favoriteEditDialog.titleAdd, string.dialogs.favoriteEditDialog.name, string.dialogs.favoriteEditDialog.auto, string.dialogs.favoriteEditDialog.ip, string.dialogs.favoriteEditDialog.port, action.favorite_edit.general_confirm, string.dialogs.favoriteEditDialog.titleEdit, action.favorite_edit.delete, screen.favorite_delete, string.general.error, string.dialogs.favoriteEditDialog.invalidPort]
open_questions: []
status: draft
---

## Goal

Save a device so that LocalSend knows it by name and can find it even when it does not appear in the nearby list.

## Steps

1. Either: on the **Send** tab, tap the heart button (Favorites) and then **Add** [ref:action.favorites.add_favorite] ([Favorite devices](../screens/favorites.md)). Or: on a nearby device, tap its info button and then **Favorite** [ref:action.device_details.favorite] ([Device details](../screens/device_details.md)); the form is then filled in with that device.
2. In **Add to favorites** [ref:string.dialogs.favoriteEditDialog.titleAdd], fill in the **Device name** [ref:string.dialogs.favoriteEditDialog.name] (leave it empty and it shows "(auto)" [ref:string.dialogs.favoriteEditDialog.auto], so the device's own name is used), the **IP Address** [ref:string.dialogs.favoriteEditDialog.ip] and the **Port** [ref:string.dialogs.favoriteEditDialog.port] (it starts as your own port).
3. Tap **Confirm** [ref:action.favorite_edit.general_confirm].

To change a favorite, open **Favorites**, tap its edit button, change the fields (the form's title is **Settings** [ref:string.dialogs.favoriteEditDialog.titleEdit]) and tap **Confirm**. To delete one, open the same form and tap **Delete** [ref:action.favorite_edit.delete]; **Delete from favorites** [ref:screen.favorite_delete] asks "Do you really want to delete from favorites …?" before it is removed.

## Result

The device appears in the **Favorites** list and, when it is nearby, with a check mark on the **Send** tab. A favorite is shown under the name you gave it.

## If it doesn't work

- When adding, LocalSend contacts the device at that address first. If it cannot, the form shows **Error** [ref:string.general.error] with an info icon that opens the reason ([Send to a device by address](send_to_an_address.md) lists the usual causes). Fix the address or port and tap **Confirm** again.
- A port that is not a whole number between 1 and 65535 shows "Enter a whole number between 1 and 65535." [ref:string.dialogs.favoriteEditDialog.invalidPort]
- Leaving the IP address empty, or the name empty when editing, does nothing when you tap **Confirm** [ref:action.favorite_edit.general_confirm].
