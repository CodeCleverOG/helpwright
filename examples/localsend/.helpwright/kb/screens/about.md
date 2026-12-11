---
id: kb.screen.about
type: screen
title: About, support and changelog
summary: About LocalSend shows who made the app, links to its website and source code, and the licence notices; the Donate screen and the Changelog are reached from Settings.
area: Settings
questions:
  - Who makes LocalSend?
  - Where do I find LocalSend's source code?
  - How do I donate to LocalSend?
  - Where can I read what changed in each version?
  - What is the What's new message after an update?
grounded_in: [screen.about, string.aboutPage.author, string.aboutPage.contributors, string.aboutPage.packagers, string.aboutPage.translators, action.about.homepage, action.about.localsend_org, action.about.source_code_github, action.about.source_code_codeberg, action.about.apache_license_2_0, action.about.license_notices, action.about.debugging, string.donationPage.title, string.donationPage.info, string.donationPage.restore, string.donationPage.thanks, screen.changelog, string.lit.breaking_change, screen.whats_new, action.whats_new.changelog_page_title, action.whats_new.general_close]
open_questions: []
status: draft
---

## What it's for

Information about the app and ways to support it.

## How to get here

On the **Settings** tab, under **Other**, tap **Open** next to **About LocalSend** ([Settings tab](settings_tab.md)).

## What's on it

### About LocalSend

- The title **About LocalSend** [ref:screen.about], the name, the copyright line, and sections **Author** [ref:string.aboutPage.author], **Contributors** [ref:string.aboutPage.contributors], **Packagers** [ref:string.aboutPage.packagers] and **Translators** [ref:string.aboutPage.translators]. Names written with an @ open that person's profile in your browser.
- Links that open in your browser: **Homepage** [ref:action.about.homepage], **localsend.org** [ref:action.about.localsend_org], **Source Code (Github)** [ref:action.about.source_code_github], **Source Code (Codeberg)** [ref:action.about.source_code_codeberg] and **Apache License 2.0** [ref:action.about.apache_license_2_0].
- **License Notices** [ref:action.about.license_notices] opens the standard list of licences of the software LocalSend uses.
- **Debugging** [ref:action.about.debugging] opens screens meant for people who need to diagnose a problem; they are not described here.

### Donate

**Support LocalSend** → **Donate** opens **Donate** [ref:string.donationPage.title] with "LocalSend is free, open-source and without any ads. If you like the app, you can support the development with a donation." [ref:string.donationPage.info] On devices with a store, you see **Donate …** buttons with the price and **Restore purchase** [ref:string.donationPage.restore]; after a purchase it says **Thank you very much!** [ref:string.donationPage.thanks]. Elsewhere it shows buttons **Github** and **Ko-fi** that open the donation pages in your browser [code:lib/pages/donation/donation_page.dart:106].

### Changelog

The **Changelog** [ref:screen.changelog] button at the bottom of the **Settings** tab lists every version, newest open first, and each version expands to show what changed. A change marked **Breaking change** [ref:string.lit.breaking_change] changes how something worked before.

### What's new

After you update to a newer version, LocalSend shows a message [ref:screen.whats_new] ("What's new in" and the version) for that version with **Changelog** [ref:action.whats_new.changelog_page_title] (opens the full list) and **Close** [ref:action.whats_new.general_close] [code:lib/config/init.dart:332]. It does not appear on the very first start.

## Where it leads

Back returns to the **Settings** tab.
