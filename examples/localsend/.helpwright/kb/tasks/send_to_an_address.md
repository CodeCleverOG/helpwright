---
id: kb.task.send_to_an_address
type: task
title: Send to a device by its address
summary: When a device does not show up, tap the Manual sending button on the Send tab, enter the end of its address (hashtag) or its full IP address, and LocalSend contacts it directly.
area: Sending files
questions:
  - How do I send to a device that doesn't appear in the list?
  - What is the hashtag number when entering an address?
  - Where do I find the IP address of the other device?
  - How do I send to the same address again?
  - Why do I get an error when I enter an address?
grounded_in: [string.sendTab.title, string.sendTab.manualSending, screen.address_input, string.dialogs.addressInput.hashtag, string.dialogs.addressInput.ip, string.dialogs.addressInput.recentlyUsed, action.address_input.general_confirm, string.general.error, screen.error]
open_questions: []
status: draft
---

## Goal

Reach a device LocalSend could not find by itself.

## Before you start

You need the other device's number: on its **Receive** tab it appears as `#` and a number under its name, and its full IP address appears when you tap its info button ([Home screen](../screens/home.md)).

## Steps

1. On the **Send** [ref:string.sendTab.title] tab, tap the pointer button next to **Nearby devices**, whose hint is "Manual sending" [ref:string.sendTab.manualSending] ([Send tab](../screens/send_tab.md)). If nothing is selected yet, LocalSend first asks what to add; choose something, otherwise it stops.
2. In **Enter address** [ref:screen.address_input], pick **Hashtag** [ref:string.dialogs.addressInput.hashtag] or **IP Address** [ref:string.dialogs.addressInput.ip].
3. With **Hashtag**, type only the last number of the address (the example is 123); LocalSend adds it to each of your own network prefixes and shows the addresses it will try. With **IP Address**, type the whole address. Below it, under "Recently used:" [ref:string.dialogs.addressInput.recentlyUsed], tap an address you used before to try it at once.
4. Tap **Confirm** [ref:action.address_input.general_confirm], or press Enter on the keyboard.

## Result

When a device answers, the dialog closes and the transfer starts as in [Send files to a nearby device](send_files.md). The address is added to "Recently used". LocalSend uses your own port ([Device name and network](../settings/network.md)).

## If it doesn't work

- Nothing happens and an **Error** [ref:string.general.error] label appears in the dialog with an info icon: tap the icon to read the reason in **Error** [ref:screen.error]. Check the number or address, that both devices are on the same network, and that the other device has the same port and encryption setting ([Devices can't find each other](../troubleshooting/devices_cannot_find_each_other.md)).
