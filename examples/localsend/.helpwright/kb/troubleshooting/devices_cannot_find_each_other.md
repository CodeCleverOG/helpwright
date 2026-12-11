---
id: kb.troubleshooting.devices_cannot_find_each_other
type: troubleshooting
title: Nearby devices stay empty or a device is missing
summary: When the Nearby devices list is empty, check that both devices run LocalSend on the same network with matching settings, search again, then use the Troubleshoot page or send by address.
area: Troubleshooting
questions:
  - Why doesn't LocalSend show any nearby devices?
  - Why can't I find my other device?
  - What can I do when devices don't see each other?
  - What does the Troubleshoot button do?
  - Why does it say Fix automatically is only for Windows?
  - What is the firewall setting for?
grounded_in: [string.sendTab.nearbyDevices, string.troubleshootPage.title, string.troubleshootPage.fixButton, string.troubleshootPage.firewall.openFirewall]
open_questions: []
status: draft
---

## What you see

Under **Nearby devices** [ref:string.sendTab.nearbyDevices] on the **Send** tab, the device you want is not there ([Send tab](../screens/send_tab.md)). Below the list there is a **Troubleshoot** [ref:string.troubleshootPage.title] button, and while the app is searching it shows a loading indicator.

## Why it happens

- The devices are on different Wi-Fi networks, or a router blocks devices from seeing each other.
- A firewall on one device blocks LocalSend.
- The two devices use different **Port**, **Multicast address** or **Encryption** settings ([Device name and network settings](../settings/network.md)). LocalSend warns on the **Settings** tab when your port or multicast address is not the default.
- Your own receiving service is stopped (**Offline**) or needs a restart: "Restart the server to apply the settings!" ([Device name and network settings](../settings/network.md)).
- **Network** is set to **Filtered** and the filter hides the network ([Network filter](../screens/network_interfaces.md)).
- On Android and Apple devices, LocalSend lacks the local network permission ([Local network permission](../permissions/local_network.md)).

## How to fix it

1. Tap the circular-arrows button next to **Nearby devices** to search again.
2. Tap **Troubleshoot** and read the page ([Troubleshoot](../screens/troubleshoot.md)); on Windows, **Fix automatically** [ref:string.troubleshootPage.fixButton] adds the firewall rules (it needs administrator rights), and on Windows and macOS **Open Firewall** [ref:string.troubleshootPage.firewall.openFirewall] opens the firewall settings.
3. Check the settings above on both devices.
4. Send by address instead ([Send to a device by its address](../tasks/send_to_an_address.md)); you can also save the device as a favorite ([Add, edit or delete a favorite device](../tasks/add_a_favorite.md)).
