---
id: kb.task.share_a_trip
type: task
title: Share a trip
summary: On the trip screen, tap Share Trip to send the destination, dates and activities as text through your device's share options.
questions:
  - How do I share my trip?
  - What gets shared?
  - Why is the Share Trip button greyed out?
  - What does "Error while sharing booking" mean?
grounded_in: [action.booking.share_trip, message.booking.error_while_sharing_booking]
open_questions: []
status: draft
---

## Goal

Send your trip's details to someone else.

## Steps

1. Open the trip: on the [Home screen](../screens/home.md) tap it ([Open a saved trip](open_a_saved_trip.md)), or confirm a new one ([Book a trip](book_a_trip.md)). The [Trip screen](../screens/booking.md) opens.
2. Tap **Share Trip** at the lower right [ref:action.booking.share_trip]. It is greyed out until the trip has loaded [code:lib/ui/booking/widgets/booking_screen.dart:53].
3. Choose how to share in your device's share options.

## Result

What you share is plain text: "Trip to" and the destination, the dates, and a list of the chosen activities [code:lib/domain/use_cases/booking/booking_share_use_case.dart:30].

## If it doesn't work

- You see "Error while sharing booking" [ref:message.booking.error_while_sharing_booking] with a **Try again** button on the message [code:lib/ui/booking/widgets/booking_screen.dart:107]. Tap **Try again**, or tap **Share Trip** [ref:action.booking.share_trip] again.
