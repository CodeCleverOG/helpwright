---
id: faq.share_a_trip
type: faq
kind: how_to
title: How do I share my trip?
questions:
  - How do I share my trip?
  - What gets shared?
  - Why is the Share Trip button greyed out?
from: kb.task.share_a_trip
grounded_in: [action.booking.share_trip]
status: approved
---

## Answer

1. Open the trip: tap it in your list on the home screen, or confirm a new one.
2. Tap **Share Trip** at the lower right [ref:action.booking.share_trip]. It is greyed out until the trip has loaded [code:lib/ui/booking/widgets/booking_screen.dart:53].
3. Choose how to share in your device's share options.

What you share is plain text: "Trip to" and the destination, the dates, and a list of the chosen activities [code:lib/domain/use_cases/booking/booking_share_use_case.dart:30]. More is in [Share a trip](../../kb/tasks/share_a_trip.md).
