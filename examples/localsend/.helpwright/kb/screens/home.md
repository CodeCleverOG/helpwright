---
id: kb.screen.home
type: screen
title: Home screen and the Receive tab
summary: The home screen is what LocalSend opens on; it holds the Receive, Send and Settings tabs, and the Receive tab shows your device name, whether you can be found, and a history button.
area: Receiving files
questions:
  - What is the first screen I see in LocalSend?
  - What does the Offline label under my device name mean?
  - Where do I find my device's IP address and port?
  - What is the small info button at the top right of the Receive tab?
  - Where do I find the list of files I received?
grounded_in: [screen.home, string.receiveTab.title, string.sendTab.title, string.settingsTab.title, string.lit.localsend, string.general.offline, action.home.receive_tab_link, string.receiveTab.infoBox.alias, string.receiveTab.infoBox.ip, string.receiveTab.infoBox.port, string.general.unknown, string.sendTab.placeItems]
open_questions: []
status: draft
---

## What it's for

The home screen is where LocalSend opens [ref:screen.home]. It has three tabs: **Receive** [ref:string.receiveTab.title], **Send** [ref:string.sendTab.title] and **Settings** [ref:string.settingsTab.title]. The **Receive** tab is the one described here; the other two have their own sections: [Send tab](send_tab.md) and [Settings tab](settings_tab.md).

## How to get here

LocalSend opens on this screen. On a phone the three tabs are along the bottom. On a wider window (a tablet or desktop) they are in a rail on the left, and on a wide desktop window the rail also shows the name **LocalSend** [ref:string.lit.localsend] above the tabs ([Moving around](../navigation.md)).

## What's on it

- The LocalSend logo, which turns slowly while you can be found by other devices and animations are on ([Appearance and animations](../settings/appearance.md)).
- Your device name in large letters (the name other people see; change it in [Device name and network](../settings/network.md)).
- Under it, either **Offline** [ref:string.general.offline] when LocalSend is not running its receiving service, or a short code made of each of your network addresses' last digits, written with a leading `#` (for example `#123`). Other devices can use this code in [Send to a device by address](../tasks/send_to_an_address.md).
- The **Receive via link** [ref:action.home.receive_tab_link] button, which opens [Receive files through a link](../tasks/receive_via_link.md).
- At the top right, two icon buttons: a history (clock) button that opens [Received files history](receive_history.md), and an info (i) button that shows or hides a card with **Device name:** [ref:string.receiveTab.infoBox.alias], **IP:** [ref:string.receiveTab.infoBox.ip] and **Port:** [ref:string.receiveTab.infoBox.port]. The card shows **Unknown** [ref:string.general.unknown] when your IP address is not known, and "-" for the name and port when you are offline. While the card is open, the history button is hidden.

## Where it leads

- Opening a request from another device shows [An incoming transfer request](receive.md) over any tab.
- Dragging files onto the app window adds them to your selection and switches to the Send tab ([Send files](../tasks/send_files.md)).
- While you drag, the screen shows the message "Place items to share." [ref:string.sendTab.placeItems] [code:lib/pages/home_page.dart:151].
