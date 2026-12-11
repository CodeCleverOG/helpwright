---
id: faq.delete_a_trip
type: faq
kind: how_to
title: How do I delete a trip?
questions:
  - How do I delete a trip?
  - How do I cancel a booking?
  - How do I remove a trip from my list?
from: kb.task.delete_a_trip
grounded_in: [action.home.area, message.home.booking_deleted]
status: approved
---

## Answer

1. On the home screen, find the trip in your list.
2. Swipe it from right to left [ref:action.home.area]. Swiping from left to right does nothing [code:lib/ui/home/widgets/home_screen.dart:166].

The trip leaves the list and you see "Booking deleted" [ref:message.home.booking_deleted]. The app doesn't ask you to confirm first, and you can't undo it from the app. More is in [Delete a trip](../../kb/tasks/delete_a_trip.md).
