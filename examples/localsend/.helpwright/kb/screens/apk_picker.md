---
id: kb.screen.apk_picker
type: screen
title: Pick apps to send
summary: On Android, the App choice lists the apps installed on the phone so you can select one or several to send as files.
area: Sending files
questions:
  - How do I send an app from my phone?
  - How do I send several apps at once?
  - Why can't I find an app in the list?
  - Why don't I see the App choice?
grounded_in: [string.sendTab.picker.app, screen.apk_picker, string.apkPickerPage.excludeSystemApps, string.apkPickerPage.excludeAppsWithoutLaunchIntent, string.apkPickerPage.apps, string.lit.select_multiple_apps, string.lit.add_length_value]
open_questions: []
status: draft
---

## What it's for

Send the installable file of an app to another device. Only on Android.

## How to get here

On the **Send** tab, choose **App** [ref:string.sendTab.picker.app] (Android only, see [Send tab](send_tab.md)).

## What's on it

- The title **Apps (APK)** [ref:screen.apk_picker], a search box, and a menu at the top right with two ticked choices: **Exclude system apps** [ref:string.apkPickerPage.excludeSystemApps] and **Exclude non-launchable apps** [ref:string.apkPickerPage.excludeAppsWithoutLaunchIntent]. System apps are left out of the list from the start.
- The number of apps ("… Apps" [ref:string.apkPickerPage.apps]) and a switch **Select Multiple Apps** [ref:string.lit.select_multiple_apps].
- The list of apps. With the switch off, tapping an app adds it to your selection and closes the list. With it on, tapping ticks or unticks apps, and a button at the bottom reads "Add 1 App" or "Add … Apps" [ref:string.lit.add_length_value]; tapping it adds them all and closes the list.
- The search box has a clear (x) button once you typed something.

## Where it leads

The apps you chose appear in your selection on the **Send** tab, ready to send ([Send files](../tasks/send_files.md)).
