---
id: kb.screen.network_interfaces
type: screen
title: Network filter
summary: Network Interfaces lets you leave out networks that LocalSend should not use, by listing addresses to allow (whitelist) or to ignore (blacklist).
area: Settings
questions:
  - How do I stop LocalSend from using a certain network?
  - What are the whitelist and blacklist?
  - How do I write an address pattern with a star?
  - Do I need to restart the server after changing the network filter?
grounded_in: [string.settingsTab.network.title, string.settingsTab.network.networkOptions.all, action.home.filtered, screen.network_interfaces, string.networkInterfacesPage.info, string.networkInterfacesPage.preview, string.networkInterfacesPage.whitelist, string.networkInterfacesPage.blacklist, action.network_interfaces.add, string.lit.123_123_123_123, string.lit.123_123_123]
open_questions: []
status: draft
---

## What it's for

By default LocalSend uses every network of your device. Here you can exclude networks you don't want (for example a VPN).

## How to get here

Turn on **Advanced settings** on the **Settings** tab, then under **Network** [ref:string.settingsTab.network.title] tap the button next to **Network** (it reads **All** [ref:string.settingsTab.network.networkOptions.all] or **Filtered** [ref:action.home.filtered]) ([Settings tab](settings_tab.md)).

## What's on it

- The title **Network Interfaces** [ref:screen.network_interfaces] and the text "By default, LocalSend uses all available network interfaces. You can exclude unwanted networks here. You need to restart the server to apply the changes." [ref:string.networkInterfacesPage.info]
- **Preview** [ref:string.networkInterfacesPage.preview]: a row of cards, one per network on your device with its addresses. A network that your filter leaves out is greyed and struck through.
- Two checkboxes, **Whitelist** [ref:string.networkInterfacesPage.whitelist] and **Blacklist** [ref:string.networkInterfacesPage.blacklist]. Only one can be on: turning one on turns the other off, and turning both off means no filter. The list you have is kept when you switch between them.
- Once either list is on: a text box for each address pattern, with a button to delete it (deleting the last one turns the filter off), an **Add** [ref:action.network_interfaces.add] button to add another box, and examples, **123.123.123.123** [ref:string.lit.123_123_123_123] and **123.123.123.\*** [ref:string.lit.123_123_123], where the star stands for any number.

## Where it leads

With a **Whitelist**, only networks matching a pattern are used; with a **Blacklist**, networks matching a pattern are left out. Restart the server afterwards ([Device name and network](../settings/network.md)).
