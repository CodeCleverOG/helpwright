---
id: faq.cannot_add_favorite
type: faq
kind: problem
title: 'Why can''t I add a favorite?'
questions:
  - 'Why can''t I add a favorite?'
  - Why does adding a favorite show an error?
  - Enter a whole number between 1 and 65535.
from: kb.task.add_a_favorite
grounded_in: [string.general.error, action.favorite_edit.general_confirm, string.dialogs.favoriteEditDialog.invalidPort]
status: approved
---

## Answer

Adding a favorite contacts the device first, so it fails when the address or port is wrong or the device is not reachable.

- If the form shows **Error** [ref:string.general.error] with an info icon, tap the icon to read the reason, fix the address or port and tap **Confirm** [ref:action.favorite_edit.general_confirm] again.
- "Enter a whole number between 1 and 65535." [ref:string.dialogs.favoriteEditDialog.invalidPort] means the port is not a whole number in that range.
- Tapping **Confirm** does nothing while the IP address is empty.

More is in [Add, edit or delete a favorite device](../../kb/tasks/add_a_favorite.md).
