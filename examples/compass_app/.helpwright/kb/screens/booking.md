---
id: kb.screen.booking
type: screen
title: Trip screen
summary: The trip screen shows one saved trip, with its destination, dates, tags and chosen activities, and has a Share Trip button.
questions:
  - What does a saved trip show?
  - Why is the Share Trip button greyed out?
  - How do I leave the trip screen?
grounded_in: [string.lit.your_chosen_activities, action.booking.share_trip, string.lit.error_while_loading_booking, action.booking.try_again, action.booking.close, screen.booking, action.activities.confirm]
open_questions: []
status: draft
---

## What it's for

This screen shows one trip: where, when, and the activities you chose.

## How to get here

It opens after you tap **Confirm** [ref:action.activities.confirm] on the [Activities screen](activities.md), and when you tap a trip in your list on the [Home screen](home.md).

## What's on it

From top to bottom:

- A large picture of the destination with its name and your dates over it, and a house-shaped button at the top right that takes you to the [Home screen](home.md) [code:lib/ui/booking/widgets/booking_header.dart:68].
- A short description of what the destination is known for, and its tags [code:lib/ui/booking/widgets/booking_header.dart:31].
- A heading **Your chosen activities** [ref:string.lit.your_chosen_activities], then each chosen activity with its picture, whether it is daytime or evening, its name and a short description.
- At the lower right, the **Share Trip** button with a share icon [ref:action.booking.share_trip]. It is greyed out until the trip has loaded [code:lib/ui/booking/widgets/booking_screen.dart:53]. See [Share a trip](../tasks/share_a_trip.md).

While the trip loads you see a spinning progress circle. If it can't load you see "Error while loading booking" [ref:string.lit.error_while_loading_booking] with a button: **Try again** [ref:action.booking.try_again] when you just confirmed a new trip, or **Close** [ref:action.booking.close] when you opened a saved trip. **Close** takes you to the [Home screen](home.md).

## Where it leads

- The house button, or going back, takes you to the [Home screen](home.md). Going back always goes home, even if you came from the Activities screen [code:lib/ui/booking/widgets/booking_screen.dart:42].
