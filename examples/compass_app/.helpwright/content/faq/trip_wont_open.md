---
id: faq.trip_wont_open
type: faq
kind: problem
title: Why does my trip say it couldn't load?
questions:
  - Why does my trip say it couldn't load?
  - What does "Error while loading booking" mean?
from: kb.screen.booking
grounded_in: [string.lit.error_while_loading_booking, action.booking.close, action.booking.try_again]
status: approved
---

## Answer

The trip couldn't load, and you see "Error while loading booking" [ref:string.lit.error_while_loading_booking]. If you opened a saved trip, tap **Close** [ref:action.booking.close] to return to the home screen, then open it again. If you just confirmed a new trip, tap **Try again** [ref:action.booking.try_again]. More is in [Trip screen](../../kb/screens/booking.md).
