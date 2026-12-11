---
id: kb.screen.device_details
type: screen
title: Device details
summary: Device Details shows one nearby device's name and protocol, a Favorite button, a Verify button, how each direction of the connection works, and a log of recent contact.
area: Sending files
questions:
  - How do I add a nearby device to my favorites?
  - How do I see what protocol version another device uses?
  - What are the logs on the device details screen?
  - How do I copy the device log?
grounded_in: [screen.device_details, action.device_details.favorite, string.dialogs.favoriteEditDialog.titleAdd, screen.favorite_delete, action.device_details.verify, string.deviceDetailsPage.info.name, string.deviceDetailsPage.info.version, string.deviceDetailsPage.channels.title, string.deviceDetailsPage.channels.you, string.deviceDetailsPage.channels.works, string.deviceDetailsPage.channels.failed, string.deviceDetailsPage.channels.notTested, string.deviceDetailsPage.channels.notSeen, action.device_details.device_details_http_channels, string.deviceDetailsPage.logs.title, string.deviceDetailsPage.logs.empty, action.device_details.copy, message.device_details.copied_to_clipboard, message.device_details.t_general_error_e]
open_questions: []
status: draft
---

## What it's for

Look at one device found nearby, mark it as a favorite, or check that it is really the device you think it is.

## How to get here

On the **Send** tab, tap the info (i) button on a device's row ([Send tab](send_tab.md)).

## What's on it

- The title **Device Details** [ref:screen.device_details].
- A **Favorite** [ref:action.device_details.favorite] button. It is filled when the device is already a favorite. Tapping it on a device that is not a favorite opens the **Add to favorites** [ref:string.dialogs.favoriteEditDialog.titleAdd] form ([Add or edit a favorite](../tasks/add_a_favorite.md)); tapping it on a favorite asks you to confirm in **Delete from favorites** [ref:screen.favorite_delete].
- A **Verify** [ref:action.device_details.verify] button that opens [Verify a device](verify.md).
- The device's **Name** [ref:string.deviceDetailsPage.info.name] and **Version** [ref:string.deviceDetailsPage.info.version] (shown as "Protocol v" and a number).
- **Channels** [ref:string.deviceDetailsPage.channels.title], shown only when the device was found over the network. A card with an arrow in each direction between **You** [ref:string.deviceDetailsPage.channels.you] and the device, saying whether that direction **Works** [ref:string.deviceDetailsPage.channels.works], **Failed** [ref:string.deviceDetailsPage.channels.failed], was **Not tested** [ref:string.deviceDetailsPage.channels.notTested] or **Not seen** [ref:string.deviceDetailsPage.channels.notSeen]. A button on the card opens a panel with more detail on each channel [ref:action.device_details.device_details_http_channels].
- **Logs** [ref:string.deviceDetailsPage.logs.title]: a time-stamped list of how this device was reached or why it could not be, or "No logs available." [ref:string.deviceDetailsPage.logs.empty]. The **Copy** [ref:action.device_details.copy] button copies the whole list to the clipboard and shows "Copied to Clipboard" [ref:message.device_details.copied_to_clipboard]; if copying fails you see "Error:" followed by the reason [ref:message.device_details.t_general_error_e]. The button is greyed out while the log is empty.

## Where it leads

Back returns to the **Send** tab.
