# LocalSend FAQ

Docs version 1.19.0 r1

---

## Contents

- **How to:** [How do I accept files automatically?](#how-do-i-accept-files-automatically) · [How do I add a device to my favorites?](#how-do-i-add-a-device-to-my-favorites) · [How do I make Share via link accept requests automatically?](#how-do-i-make-share-via-link-accept-requests-automatically) · [How do I change my device name?](#how-do-i-change-my-device-name) · [How do I change the language of the app?](#how-do-i-change-the-language-of-the-app) · [How do I change where received files are saved?](#how-do-i-change-where-received-files-are-saved) · [How do I keep LocalSend running in the tray or start it with my computer?](#how-do-i-keep-localsend-running-in-the-tray-or-start-it-with-my-computer) · [How do I find and open a file I received?](#how-do-i-find-and-open-a-file-i-received) · [How do I receive a file from another device?](#how-do-i-receive-a-file-from-another-device) · [How do I receive files from someone who only has a web browser?](#how-do-i-receive-files-from-someone-who-only-has-a-web-browser) · [How do I protect receiving with a PIN?](#how-do-i-protect-receiving-with-a-pin) · [How do I send a file to another device?](#how-do-i-send-a-file-to-another-device) · [How do I send a text or a link to another device?](#how-do-i-send-a-text-or-a-link-to-another-device) · [How do I send to a device that is not in the list?](#how-do-i-send-to-a-device-that-is-not-in-the-list) · [How do I send files to someone who does not have LocalSend?](#how-do-i-send-files-to-someone-who-does-not-have-localsend) · [How do I start, stop or restart receiving?](#how-do-i-start-stop-or-restart-receiving) · [How do I switch to dark mode or change the colors?](#how-do-i-switch-to-dark-mode-or-change-the-colors)
- **Troubleshooting:** [Why does the browser say the link is not safe?](#why-does-the-browser-say-the-link-is-not-safe) · [Why can't I add a favorite?](#why-cant-i-add-a-favorite) · [Why can I not open a file I received?](#why-can-i-not-open-a-file-i-received) · [Why does LocalSend not show any nearby devices?](#why-does-localsend-not-show-any-nearby-devices) · [Why can't other devices send files to me?](#why-cant-other-devices-send-files-to-me) · [Why does LocalSend ask for storage or install permission on Android?](#why-does-localsend-ask-for-storage-or-install-permission-on-android)
- **Good to know:** [What do Auto Finish and Save to history do?](#what-do-auto-finish-and-save-to-history-do) · [What do port, encryption and multicast address change?](#what-do-port-encryption-and-multicast-address-change) · [What is the difference between Single recipient and Multiple recipients?](#what-is-the-difference-between-single-recipient-and-multiple-recipients) · [Why does LocalSend ask for access to my local network?](#why-does-localsend-ask-for-access-to-my-local-network) · [Why does LocalSend list a location permission on iPhone or Mac?](#why-does-localsend-list-a-location-permission-on-iphone-or-mac) · [Why does LocalSend ask for access to my photos?](#why-does-localsend-ask-for-access-to-my-photos)

---

## How do I accept files automatically?

Turn on **Quick Save** on the **Settings** tab.

1. On the **Settings** tab, under **Receive**, turn on **Quick Save** to accept every file request. Everyone on your network can then send you files.
2. Or turn on **Quick Save for "Favorites"** to accept only from devices in your favorites. It is already on in a new install.

Only one of the two can be on. Text and link messages still show the request screen.

### Also asked as

- How do I accept files only from my favorite devices?
- What is Quick Save?
- Why am I not asked before files arrive?

---

## How do I add a device to my favorites?

Open **Favorites** from the **Send** tab and tap **Add**, or add a nearby device from its details.

1. On the **Send** tab, tap the heart button and then **Add**. Or tap a nearby device's info button and then **Favorite**.
2. Fill in **Device name** (empty means the device's own name is used), **IP Address** and **Port**.
3. Tap **Confirm**.

To change one, open **Favorites**, tap its edit button and tap **Confirm** after your changes. To remove it, tap **Delete** in that form and confirm.

### Also asked as

- How do I rename or delete a favorite?
- What is a favorite device for?

---

## How do I make Share via link accept requests automatically?

Turn on **Advanced settings** on the **Settings** tab, then in **Send** turn on **Automatically accept requests in "Share via link" mode**. The checkbox on the link page then starts ticked.

The other switch, **Create checksums when sending files**, is off at first; when on, LocalSend calculates a checksum of each file before sending.

### Also asked as

- What does Create checksums when sending files do?

---

## How do I change my device name?

On the **Settings** tab, under **Network**, tap **Device name**.

1. In **Device name**, type a name, or use "Generate random alias" or "Use system name".
2. Tap **Confirm**. The name cannot be empty.

If "Restart the server to apply the settings!" appears, restart the server with the refresh button next to **Server**.

### Also asked as

- How do other devices see me?
- How do I get a random name?

---

## How do I change the language of the app?

On the **Settings** tab, under **General**, tap the button next to **Language** and choose a language. It shows **System** when it follows your device.

### Also asked as

- Can LocalSend use my phone language?

---

## How do I change where received files are saved?

On the **Settings** tab, under **Receive**, tap **Save to folder** and choose a folder. It is only there on computers and Android.

- The button shows "(Downloads)" until you choose another folder; tap it while a folder is chosen to go back to Downloads.
- Photos and videos go to the gallery when **Save media to gallery** is on, which it is at first. That option exists only on devices with a gallery, and you can override it for one transfer in **Options** on the request screen.

### Also asked as

- Why is there no Save to folder setting?
- Why are my received photos not in my gallery?

---

## How do I keep LocalSend running in the tray or start it with my computer?

These options are only on computers, in the **General** section of the **Settings** tab.

- **Minimize to the System Tray/Menu Bar when closing** keeps LocalSend running when you close the window, so you can still receive.
- **Autostart after login** starts it when you log in; then **Autostart: Start hidden** starts it without the window.
- **Always on top** is greyed out under Wayland on Linux: "Not supported on Wayland".
- On Windows, with **Advanced settings** on, **Show LocalSend in context menu** adds the right-click entry.
- On Linux, with **Advanced settings** on, **Software rendering** helps if the window stays blank; it takes effect after a restart.

### Also asked as

- How do I keep LocalSend on top of other windows?
- How do I add LocalSend to the right-click menu on Windows?
- Why is the Always on top option greyed out?
- What if the window stays blank on Linux?

---

## How do I find and open a file I received?

Open the history from the **Receive** tab.

1. On the **Receive** tab, tap the history (clock) button at the top right.
2. Tap a file or message to open it, or use the menu on its row to show it in its folder or see its details. **Open folder** opens the whole save folder (not on iPhone or iPad).
3. To empty the list, tap **Delete history** and confirm with **Delete**. Deleting entries only clears the list.

Entries appear only while **Save to history** is on.

### Also asked as

- Where is my received files history?
- How do I clear the history of received files?
- How do I read a message someone sent me?

---

## How do I receive a file from another device?

Keep LocalSend open; when someone sends you something, a request appears and you tap **Accept** or **Decline**.

1. Make sure the **Receive** tab does not say **Offline**.
2. When the request appears, tap **Accept** or **Decline**. To check who sent it, tap **Verify**; to choose a folder or untick files first, tap **Options**.
3. Watch the progress and tap **Done** when it finishes.

Files go to your **Save to folder** (the Downloads folder by default), and photos and videos go to the gallery when **Save media to gallery** is on. Each file is added to the history.

### Also asked as

- How do I accept or decline files?
- What do I need to do to receive files?
- Where are the files I received saved?

---

## How do I receive files from someone who only has a web browser?

Open **Receive via link** and give the other person the link.

1. On the **Receive** tab, tap **Receive via link**.
2. On the page, wait for the link and give it, or its QR code, to the other person.
3. Optional: tick **Require PIN** or **Automatically accept requests**.
4. When they upload, accept the request as for any other transfer, unless uploads are accepted automatically.

Going back from the page stops it.

### Also asked as

- How do I let someone upload files to my phone?
- Can I require a PIN for uploads?

---

## How do I protect receiving with a PIN?

Turn on **Require PIN** on the **Settings** tab.

1. On the **Settings** tab, under **Receive**, turn on **Require PIN**.
2. Type the PIN in **Enter PIN** and tap **Confirm**.
3. Tell the PIN to people who send you files.

Turn the switch off to remove it. If the receiving service is running, LocalSend restarts it.

### Also asked as

- How do I remove the PIN?
- Why does the sender ask me for a PIN?

---

## How do I send a file to another device?

Open LocalSend on both devices (on the same Wi-Fi), pick what to send on the **Send** tab, then tap the other device.

1. On the **Send** tab, under **Selection**, tap **File**, **Folder** or **Media** (photos and videos). Which choices appear depends on your device. On a computer you can also drag files onto the LocalSend window.
2. Choose the items. To add more, tap **Add**.
3. Under **Nearby devices**, tap the device you want.
4. Wait for "Waiting for response…" to change: the other person has to accept. If they set a PIN, type it in **Enter PIN** and tap **Confirm**.

When they accept, you see each file's progress and then **Done**.

### Also asked as

- How do I send a folder?
- How do I send photos and videos?
- How do I send files from my computer to my phone?

---

## How do I send a text or a link to another device?

Use **Text** or **Paste** instead of a file.

1. On the **Send** tab, tap **Text** to type something, or **Paste** to use what you copied.
2. If you chose **Text**, type it in **Type message** and tap **Confirm**.
3. Tap a device under **Nearby devices**.

The other device shows "sent you a link:" when your text is a web address, otherwise "sent you a message:". If nothing is on your clipboard, **Paste** shows "No items in Clipboard.".

### Also asked as

- How do I send what I copied?
- How do I send a message instead of a file?

---

## How do I send to a device that is not in the list?

Send to it by address: tap the manual sending button on the **Send** tab and type the end of its address or the full address.

1. On the **Send** tab, tap the pointer button next to **Nearby devices** (its hint is "Manual sending"). Select something to send first, or LocalSend asks what to add.
2. In **Enter address**, pick **Hashtag** and type the last number of the other device's address, or pick **IP Address** and type the whole address. Addresses you used before are under "Recently used:"; tap one to try it.
3. Tap **Confirm**.

On the other device, the number is shown after the number sign under its name on the **Receive** tab.

### Also asked as

- How do I send to an IP address?
- What do I type for the hashtag?
- How do I send to the same address again?

---

## How do I send files to someone who does not have LocalSend?

Use **Share via link**: the other person opens the link in a web browser on the same network.

1. Select the files on the **Send** tab, then tap the gear button next to **Nearby devices** and choose **Share via link**.
2. On **Share via link**, wait for the link under "Open this link in your browser:". Give it to the other person, or open the **QR Code** with the QR icon next to the link.
3. When they open it, their request appears under **Requests**. Tap the check button to accept, or tick **Automatically accept requests** before.

To require a PIN, tick **Require PIN** and give them the PIN. Going back from the page stops sharing.

### Also asked as

- How do I share files with a link?
- How do I show a QR code for the link?
- How do I accept a download request from a browser?

---

## How do I start, stop or restart receiving?

Use the buttons next to **Server** on the **Settings** tab, under **Network**.

- While it is stopped, the label adds "(Offline)" and a play button starts it.
- While it runs, a refresh button restarts it and a stop button stops it. Stopping means nobody can send to you and the **Receive** tab shows **Offline**.
- "Restart the server to apply the settings!" means your name, port or encryption changed. Restart to apply them.

### Also asked as

- What does Restart the server to apply the settings mean?
- How do I stop others from sending to me?

---

## How do I switch to dark mode or change the colors?

On the **Settings** tab, under **General**, change **Theme** and **Color**.

1. **Theme**: **System**, **Light** or **Dark**.
2. **Color**: **OLED** makes the background black and switches the theme to **Dark**; **Custom** opens a color picker where **Confirm** applies your choice.
3. To stop the effects, turn off **Animations**.

### Also asked as

- How do I get a black theme for an OLED screen?
- How do I use my own color?
- How do I turn off animations?

---

## Why does the browser say the link is not safe?

With **Encryption** ticked, the link uses a certificate that LocalSend made itself, and browsers warn about it. The page says: "LocalSend uses a self-signed certificate. You need to accept it in your browser." Accept it in the browser to continue.

### Also asked as

- Why does the browser warn about a certificate?

---

## Why can't I add a favorite?

Adding a favorite contacts the device first, so it fails when the address or port is wrong or the device is not reachable.

- If the form shows **Error** with an info icon, tap the icon to read the reason, fix the address or port and tap **Confirm** again.
- "Enter a whole number between 1 and 65535." means the port is not a whole number in that range.
- Tapping **Confirm** does nothing while the IP address is empty.

### Also asked as

- Why does adding a favorite show an error?
- Enter a whole number between 1 and 65535.

---

## Why can I not open a file I received?

The file was probably moved, renamed or deleted after it arrived.

LocalSend shows **Cannot open file**: 'Could not open "…". Has this file been moved, renamed or deleted?' where … is the file's path. Check that path in the file's details in the history, then close the message with **Close**.

### Also asked as

- Cannot open file
- Could not open the file. Has this file been moved, renamed or deleted?

---

## Why does LocalSend not show any nearby devices?

Most often the two devices are not on the same network, or a firewall blocks LocalSend.

1. Tap the circular-arrows button next to **Nearby devices** to search again.
2. Tap **Troubleshoot**. On Windows, **Fix automatically** adds firewall rules and needs administrator rights; on Windows and macOS, **Open Firewall** opens the firewall settings.
3. Check that both devices use the same port, multicast address and encryption, that **Network** is not filtering your network, and that LocalSend may use the local network.
4. Send by address instead, or save the device as a favorite.

### Also asked as

- Why can't I find my other device?
- What does Troubleshoot do?
- Why does Fix automatically only work on Windows?

---

## Why can't other devices send files to me?

Check first whether the **Receive** tab says **Offline**: then your receiving service is stopped. Start it with the play button next to **Server** on the **Settings** tab.

Other causes: LocalSend was closed (it keeps running only if **Minimize to the System Tray/Menu Bar when closing** is on), a firewall blocks it, you changed the port or encryption, you are already receiving, or you set **Require PIN** and the sender does not know it.

### Also asked as

- Why does the Receive tab say Offline?
- Do I have to keep LocalSend open to receive?

---

## Why does LocalSend ask for storage or install permission on Android?

LocalSend asks for file and photo access when you pick a **Folder** or **Media**, to save received files on Android versions before 13, and for permission to install apps when you open a received app file.

If you refuse, picking can fail with **No permission**: "You have not granted the necessary permissions. Please grant them in the settings." Close it with **Close**, allow access in Android's settings for LocalSend, and pick again.

### Also asked as

- Why does it say No permission when I pick a folder?
- Why does it ask to install apps?

---

## What do Auto Finish and Save to history do?

Both are under **Receive** on the **Settings** tab.

- **Auto Finish** closes the progress screen by itself three seconds after a transfer finishes. It starts off.
- **Save to history** is on at first. When off, new transfers are not added to the history; entries already there stay.

### Also asked as

- What is Auto Finish?
- How do I stop LocalSend keeping a history of received files?

---

## What do port, encryption and multicast address change?

They are advanced network options on the **Settings** tab; turn on **Advanced settings** to see them. Other devices have to use the same **Port**, **Multicast address** and **Encryption** to find you.

- With a custom port, LocalSend warns: "You might not be detected by other devices because you are using a custom port. (default: …)".
- Turning **Encryption** off shows **Encryption disabled**: "Communication now takes place via the unencrypted HTTP protocol. To use HTTPS protocol, enable encryption again."
- **Discovery Timeout** is a number you can type.

### Also asked as

- How do I turn encryption off?
- Why can other devices not see me after I changed the port?
- What is the discovery timeout?

---

## What is the difference between Single recipient and Multiple recipients?

With **Single recipient** your selection is cleared after the transfer finishes; with **Multiple recipients** it is kept, so you can send it to more devices.

Change it with the gear button next to **Nearby devices** on the **Send** tab. **Single recipient** is the mode at first. **Explanation** opens **Send modes** with these descriptions. **Share via link** opens a link page instead.

### Also asked as

- Why did my selection disappear after sending?
- How do I send the same files to several devices?

---

## Why does LocalSend ask for access to my local network?

LocalSend uses the local network to find and connect to nearby devices: "The app uses the local network to find and connect to nearby devices."

If you say no, LocalSend cannot find other devices and transfers may not work. On Android a panel appears at start: **No permission**, with **Settings**, which opens LocalSend's page in the system settings so you can allow it.

### Also asked as

- What happens if I deny the local network permission?
- How do I allow it later?

---

## Why does LocalSend list a location permission on iPhone or Mac?

The permission text says "The app requires the local IP to communicate." It is declared for iPhone, iPad and Mac. The manual does not say more than that, for example when the prompt appears.

### Also asked as

- Does LocalSend track my location?

---

## Why does LocalSend ask for access to my photos?

On iPhone, iPad and Mac, LocalSend asks to read photos so you can pick some to send ("The app needs photo library access so that the user can select photos to share.") and to add received photos and videos to your library ("The app saves received media to the photo library.").

If LocalSend cannot read what you pick, it shows **No permission**. Allow photo access in your device's settings and try again. You can still send with **File** and **Folder**.

### Also asked as

- What if I do not allow photo access?
- Why are received photos saved to my photo library?
