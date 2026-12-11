---
id: kb.task.delete_a_trip
type: task
title: Delete a trip
summary: On the home screen, swipe a trip from right to left to delete it at once, without a confirmation.
questions:
  - How do I delete a trip?
  - How do I cancel a booking?
  - Can I undo deleting a trip?
  - What does "Error while deleting booking" mean?
grounded_in: [action.home.area, message.home.booking_deleted, message.home.error_while_deleting_booking]
open_questions: []
status: draft
---

## Goal

Remove a trip you no longer want from your list.

## Steps

1. On the [Home screen](../screens/home.md), find the trip in your list.
2. Swipe it from right to left [ref:action.home.area]. A trash icon appears behind it [code:lib/ui/home/widgets/home_screen.dart:175].

## Result

The app deletes the trip as soon as you swipe, without asking you to confirm, and you can't undo it from the app. The trip leaves the list and you see "Booking deleted" [ref:message.home.booking_deleted].

## If it doesn't work

- You see "Error while deleting booking" [ref:message.home.error_while_deleting_booking]. The trip stays in your list. Swipe it again.
- Swiping from left to right does nothing: only right to left deletes [code:lib/ui/home/widgets/home_screen.dart:166].
