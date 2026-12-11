---
id: kb.screen.receive
type: screen
title: An incoming transfer request
summary: When another device wants to send you files, a screen shows who it is and how many files, with Accept, Decline, Verify and Options.
area: Receiving files
questions:
  - What do I see when someone sends me a file?
  - Can I decline a request?
  - What happens if I go back on the request screen?
  - Why is the Accept button greyed out?
  - What happens when someone sends me a link or a text message?
  - What does the message "The sender has canceled the request." mean?
grounded_in: [string.receivePage.subTitle, string.receivePage.subTitleMessage, string.receivePage.subTitleLink, action.receive.verify_page_title, action.receive.receive_options_page_title, action.receive.accept, action.receive.decline, action.receive.copy, action.receive.general_open, action.receive.general_close, message.receive.copied_to_clipboard, string.receivePage.canceled, action.receive.general_close_2, screen.receive]
open_questions: []
status: draft
---

## What it's for

Decide whether to take what another LocalSend device wants to send you. The steps are in [Receive files](../tasks/receive_files.md).

## How to get here

It opens by itself over whatever you are doing when another device starts a transfer to you, unless **Quick Save** accepts it without asking ([Receive settings](../settings/receive_settings.md)). On desktop, if the window is minimised or hidden in the system tray, LocalSend brings it back first [code:lib/provider/network/server/controller/receive_controller.dart:204]. You also see this screen, in a message-only form, when you open a received message from [Received files history](receive_history.md).

## What's on it

- The sender's device icon, its name (the name you gave it, if it is one of your favorites) and its model.
- A line saying what is coming: "wants to send you a file" or, for more, "wants to send you … files" [ref:string.receivePage.subTitle], where … is the number of files. For a message it says "sent you a message:" [ref:string.receivePage.subTitleMessage] or "sent you a link:" [ref:string.receivePage.subTitleLink].
- **Verify** [ref:action.receive.verify_page_title] ([Verify a device](verify.md)) and **Options** [ref:action.receive.receive_options_page_title] ([Receive options](receive_options.md)). They show only when the sender can be identified, and **Verify** is greyed out when the sender is not using encryption (the HTTP badge).
- **Accept** [ref:action.receive.accept] and **Decline** [ref:action.receive.decline]. **Accept** is greyed out when you have unticked every file in **Options**.
- For a message: the message text, then **Copy** [ref:action.receive.copy] (copies it and closes the request), and for a link also **Open** [ref:action.receive.general_open] (opens it in your browser and closes the request), and **Close** [ref:action.receive.general_close]. On desktop copying also shows "Copied to Clipboard" [ref:message.receive.copied_to_clipboard].
- If the sender cancels before you decide: "The sender has canceled the request." [ref:string.receivePage.canceled] and a **Close** [ref:action.receive.general_close_2] button.

## Where it leads

- **Accept** opens [Transfer progress](progress.md).
- **Decline**, or going back with the back button or swipe, declines the request [code:lib/pages/receive_page.dart:84]. On desktop, the Escape key also declines and Enter accepts.
