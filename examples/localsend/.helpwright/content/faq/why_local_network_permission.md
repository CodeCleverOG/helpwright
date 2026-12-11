---
id: faq.why_local_network_permission
type: faq
kind: meaning
title: Why does LocalSend ask for access to my local network?
questions:
  - Why does LocalSend ask for access to my local network?
  - What happens if I deny the local network permission?
  - How do I allow it later?
from: kb.permission.local_network
grounded_in: [string.lit.the_app_uses_the_local_network_to_find_and_connect_to_nearby_devices, string.dialogs.localNetworkUnauthorized.title, string.dialogs.localNetworkUnauthorized.gotoSettings]
status: approved
---

## Answer

LocalSend uses the local network to find and connect to nearby devices: "The app uses the local network to find and connect to nearby devices." [ref:string.lit.the_app_uses_the_local_network_to_find_and_connect_to_nearby_devices]

If you say no, LocalSend cannot find other devices and transfers may not work. On Android a panel appears at start: **No permission** [ref:string.dialogs.localNetworkUnauthorized.title], with **Settings** [ref:string.dialogs.localNetworkUnauthorized.gotoSettings], which opens LocalSend's page in the system settings so you can allow it.

More is in [Local network permission](../../kb/permissions/local_network.md).
