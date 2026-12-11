---
id: faq.no_nearby_devices
type: faq
kind: problem
title: Why does LocalSend not show any nearby devices?
questions:
  - Why does LocalSend not show any nearby devices?
  - 'Why can''t I find my other device?'
  - What does Troubleshoot do?
  - Why does Fix automatically only work on Windows?
from: kb.troubleshooting.devices_cannot_find_each_other
grounded_in: [string.sendTab.nearbyDevices, string.troubleshootPage.title, string.troubleshootPage.fixButton, string.troubleshootPage.firewall.openFirewall]
status: approved
---

## Answer

Most often the two devices are not on the same network, or a firewall blocks LocalSend.

1. Tap the circular-arrows button next to **Nearby devices** [ref:string.sendTab.nearbyDevices] to search again.
2. Tap **Troubleshoot** [ref:string.troubleshootPage.title]. On Windows, **Fix automatically** [ref:string.troubleshootPage.fixButton] adds firewall rules and needs administrator rights; on Windows and macOS, **Open Firewall** [ref:string.troubleshootPage.firewall.openFirewall] opens the firewall settings.
3. Check that both devices use the same port, multicast address and encryption, that **Network** is not filtering your network, and that LocalSend may use the local network.
4. Send by address instead, or save the device as a favorite.

More is in [Nearby devices stay empty or a device is missing](../../kb/troubleshooting/devices_cannot_find_each_other.md).
