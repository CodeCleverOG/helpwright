---
id: kb.permission.local_network
type: permission
title: Local network permission
summary: LocalSend needs to talk to other devices on your Wi-Fi; iPhone, iPad and Mac ask for local network access, and newer Android versions ask when the app starts.
area: Permissions
questions:
  - Why does LocalSend ask to find devices on my local network?
  - What happens if I deny the local network permission?
  - How do I give LocalSend local network access later?
  - Why does LocalSend say No permission when it starts?
grounded_in: [permission.ios.local_network, permission.macos.local_network, string.lit.the_app_uses_the_local_network_to_find_and_connect_to_nearby_devices, string.dialogs.localNetworkUnauthorized.title, string.dialogs.localNetworkUnauthorized.description, string.dialogs.localNetworkUnauthorized.gotoSettings]
open_questions: []
status: draft
---

## Why the app asks

To find and connect to nearby devices. On iPhone, iPad [ref:permission.ios.local_network] and Mac [ref:permission.macos.local_network], the system message says "The app uses the local network to find and connect to nearby devices." [ref:string.lit.the_app_uses_the_local_network_to_find_and_connect_to_nearby_devices]

## When it asks

When LocalSend first needs the network. On Android, newer versions block finding devices until it is granted, so LocalSend asks when the app starts [code:lib/config/init.dart:222].

## If you say no

LocalSend cannot find other devices, and transfers may not work. On Android a panel appears at start: **No permission** [ref:string.dialogs.localNetworkUnauthorized.title], "LocalSend can't find other devices without having the permission to scan the local network. Please grant this permission in the settings." [ref:string.dialogs.localNetworkUnauthorized.description] It has **Close** and **Settings** [ref:string.dialogs.localNetworkUnauthorized.gotoSettings], which opens LocalSend's page in the system settings where you can allow it.
