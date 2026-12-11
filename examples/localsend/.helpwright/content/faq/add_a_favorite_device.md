---
id: faq.add_a_favorite_device
type: faq
kind: how_to
title: How do I add a device to my favorites?
questions:
  - How do I add a device to my favorites?
  - How do I rename or delete a favorite?
  - What is a favorite device for?
from: kb.task.add_a_favorite
grounded_in: [action.favorites.add_favorite, action.device_details.favorite, string.dialogs.favoriteEditDialog.name, string.dialogs.favoriteEditDialog.ip, string.dialogs.favoriteEditDialog.port, action.favorite_edit.general_confirm, action.favorite_edit.delete]
status: approved
---

## Answer

Open **Favorites** from the **Send** tab and tap **Add**, or add a nearby device from its details.

1. On the **Send** tab, tap the heart button and then **Add** [ref:action.favorites.add_favorite]. Or tap a nearby device's info button and then **Favorite** [ref:action.device_details.favorite].
2. Fill in **Device name** [ref:string.dialogs.favoriteEditDialog.name] (empty means the device's own name is used), **IP Address** [ref:string.dialogs.favoriteEditDialog.ip] and **Port** [ref:string.dialogs.favoriteEditDialog.port].
3. Tap **Confirm** [ref:action.favorite_edit.general_confirm].

To change one, open **Favorites**, tap its edit button and tap **Confirm** after your changes. To remove it, tap **Delete** [ref:action.favorite_edit.delete] in that form and confirm.

More is in [Add, edit or delete a favorite device](../../kb/tasks/add_a_favorite.md).
