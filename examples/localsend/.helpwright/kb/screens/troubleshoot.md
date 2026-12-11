---
id: kb.screen.troubleshoot
type: screen
title: Troubleshoot
summary: Troubleshoot lists three common problems with LocalSend, each with a solution, and on Windows and Mac buttons that open or change the firewall.
area: Help
questions:
  - Where does LocalSend explain why devices can't find each other?
  - What is the Fix automatically button?
  - What does Open Firewall do?
  - Why don't I see Fix automatically on my device?
grounded_in: [action.home.troubleshoot_page_title, screen.troubleshoot, string.troubleshootPage.subTitle, string.troubleshootPage.firewall.symptom, action.troubleshoot.fix_button, action.troubleshoot.open_firewall, string.troubleshootPage.noDiscovery.symptom, string.troubleshootPage.noConnection.symptom, screen.not_available_on_platform]
open_questions: []
status: draft
---

## What it's for

Short answers to the most common reasons transfers fail. The same advice, with more steps, is in [Devices can't find each other](../troubleshooting/devices_cannot_find_each_other.md) and [Other devices cannot send to me](../troubleshooting/others_cannot_send_to_me.md).

## How to get here

On the **Send** tab, tap **Troubleshoot** [ref:action.home.troubleshoot_page_title] below the device list ([Send tab](send_tab.md)).

## What's on it

- The title **Troubleshoot** [ref:screen.troubleshoot] and "Does the app not work as expected? Here you can find some common solutions to problems." [ref:string.troubleshootPage.subTitle]
- Only on desktop: "This device can send files to other devices but other devices cannot send files to this device." [ref:string.troubleshootPage.firewall.symptom] with its solution (allow incoming connections, TCP and UDP, on your LocalSend port) and, on Windows, **Fix automatically** [ref:action.troubleshoot.fix_button]; on Windows and macOS, **Open Firewall** [ref:action.troubleshoot.open_firewall]. On Windows **Fix automatically** adds two firewall rules for your port and asks for administrator rights; a small info button shows the exact commands. **Open Firewall** opens the Windows firewall window or the firewall settings of macOS [code:lib/pages/troubleshoot_page.dart:34].
- "This device cannot discover other devices." [ref:string.troubleshootPage.noDiscovery.symptom] with its solution.
- "Both devices cannot discover each other nor can they share files." [ref:string.troubleshootPage.noConnection.symptom] with its solution.
- On a device where the fix is not available, tapping one of these buttons would show **Not available** [ref:screen.not_available_on_platform] with the devices it works on.

## Where it leads

Back returns to the **Send** tab.
