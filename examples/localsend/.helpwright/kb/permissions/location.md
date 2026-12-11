---
id: kb.permission.location
type: permission
title: Location permission on iPhone, iPad and Mac
summary: Apple devices list a location permission that LocalSend states it needs for the device's local IP address.
area: Permissions
questions:
  - Why does LocalSend ask for my location on iPhone or Mac?
  - Does LocalSend track my location?
grounded_in: [string.lit.the_app_requires_the_local_ip_to_communicate, permission.ios.location_when_in_use, permission.ios.location_always_and_when_in_use, permission.macos.location_when_in_use, permission.macos.location_always_and_when_in_use]
open_questions:
  - Unknown whether and when the system actually shows a location prompt, since the code that reads the network name was not read for this manual.
status: draft
---

## Why the app asks

The permission text on iPhone, iPad and Mac says "The app requires the local IP to communicate." [ref:string.lit.the_app_requires_the_local_ip_to_communicate] It is declared for both "when in use" and "always and when in use" access, on iPhone and iPad [ref:permission.ios.location_when_in_use] [ref:permission.ios.location_always_and_when_in_use] and on Mac [ref:permission.macos.location_when_in_use] [ref:permission.macos.location_always_and_when_in_use].

## When it asks

Unknown: when the system shows the prompt.

## If you say no

Unknown: the manual cannot say what LocalSend does without it. If devices cannot find each other, see [Devices can't find each other](../troubleshooting/devices_cannot_find_each_other.md).
