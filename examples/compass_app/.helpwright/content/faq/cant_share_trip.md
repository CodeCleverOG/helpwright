---
id: faq.cant_share_trip
type: faq
kind: problem
title: Why can't I share my trip?
questions:
  - Why can't I share my trip?
  - Share doesn't work
  - What does "Error while sharing booking" mean?
from: kb.task.share_a_trip
grounded_in: [message.booking.error_while_sharing_booking, action.booking.share_trip]
status: approved
---

## Answer

Sharing failed, and you see "Error while sharing booking" [ref:message.booking.error_while_sharing_booking]. Tap **Try again** on the message [code:lib/ui/booking/widgets/booking_screen.dart:107], or tap **Share Trip** again [ref:action.booking.share_trip]. If **Share Trip** is greyed out, the trip hasn't finished loading [code:lib/ui/booking/widgets/booking_screen.dart:53]. More is in [Share a trip](../../kb/tasks/share_a_trip.md).
