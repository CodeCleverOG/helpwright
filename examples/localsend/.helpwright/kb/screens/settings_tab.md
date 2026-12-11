---
id: kb.screen.settings_tab
type: screen
title: Settings tab
summary: The Settings tab lists every preference of LocalSend in five sections, General, Receive, Send (advanced only), Network and Other.
area: Settings
questions:
  - Where are LocalSend's settings?
  - What does the Advanced settings checkbox do?
  - Why don't I see a setting that someone else describes?
  - Where do I find the app version?
grounded_in: [string.settingsTab.title, string.settingsTab.general.title, string.settingsTab.receive.title, string.settingsTab.send.title, string.settingsTab.network.title, string.settingsTab.other.title, string.aboutPage.title, action.home.general_open, string.settingsTab.other.support, action.home.other_donate, string.settingsTab.other.privacyPolicy, action.home.general_open_2, string.settingsTab.other.termsOfUse, string.settingsTab.advancedSettings, string.lit.version_combinedstring, action.home.changelog_page_title]
open_questions: []
status: draft
---

## What it's for

Change how LocalSend looks, how it receives and sends, and how it appears on the network. Each choice is explained in its own section; this one tells you where things are.

## How to get here

Open LocalSend and tap the **Settings** [ref:string.settingsTab.title] tab ([Home screen](home.md)).

## What's on it

- **General** [ref:string.settingsTab.general.title]: **Theme**, **Color**, **Language**, and on desktop the window options ([Appearance and animations](../settings/appearance.md), [Desktop window and startup options](../settings/desktop_window.md)).
- **Receive** [ref:string.settingsTab.receive.title]: **Quick Save**, **Quick Save for "Favorites"**, **Require PIN**, **Save to folder**, **Save media to gallery**, **Auto Finish**, **Save to history**, and with advanced settings **Verify checksums when receiving files** ([Receive settings](../settings/receive_settings.md)).
- **Send** [ref:string.settingsTab.send.title], shown only when advanced settings are on: **Automatically accept requests in "Share via link" mode** and **Create checksums when sending files** ([Send settings](../settings/send_settings.md)).
- **Network** [ref:string.settingsTab.network.title]: the server controls, **Device name**, and with advanced settings the device type, model, port, network filter, discovery timeout, encryption and multicast address ([Device name and network](../settings/network.md)).
- **Other** [ref:string.settingsTab.other.title]: **About LocalSend** [ref:string.aboutPage.title] with an **Open** [ref:action.home.general_open] button ([About](about.md)), **Support LocalSend** [ref:string.settingsTab.other.support] with a **Donate** [ref:action.home.other_donate] button ([About](about.md)), **Privacy Policy** [ref:string.settingsTab.other.privacyPolicy] with an **Open** button that opens the privacy page in your browser [ref:action.home.general_open_2], and on iPhone, iPad and Mac **Terms of Use** [ref:string.settingsTab.other.termsOfUse] that opens Apple's standard terms in your browser.
- A checkbox **Advanced settings** [ref:string.settingsTab.advancedSettings] at the bottom right. It starts off [code:lib/provider/persistence_provider.dart:452]. Turning it on shows the settings marked "advanced" in the sections above, and the choice is kept for next time.
- Below it, the LocalSend logo, the version ("Version: …" [ref:string.lit.version_combinedstring]), the copyright line and a **Changelog** [ref:action.home.changelog_page_title] button ([Changelog](about.md)).

## Where it leads

**Language** opens [Language](language.md). **Network** (advanced) opens [Network filter](network_interfaces.md). The **Custom** colour choice opens a colour picker ([Appearance and animations](../settings/appearance.md)).
