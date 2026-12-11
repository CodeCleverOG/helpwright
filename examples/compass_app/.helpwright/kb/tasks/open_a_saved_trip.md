---
id: kb.task.open_a_saved_trip
type: task
title: Open a saved trip
summary: On the home screen, tap a trip in your list to see its destination, dates and activities.
questions:
  - How do I see my saved trips?
  - How do I open a trip I booked earlier?
  - Why is my trip list empty?
  - What does "Error while loading booking" mean?
grounded_in: [action.home.button_2, string.lit.error_while_loading_booking, action.booking.close]
open_questions: []
status: draft
---

## Goal

Look at a trip you saved earlier.

## Steps

1. On the [Home screen](../screens/home.md), find the trip in your list. Each trip shows its destination name and dates.
2. Tap the trip [ref:action.home.button_2].

## Result

The [Trip screen](../screens/booking.md) opens with the destination, dates, tags and the activities you chose. Going back returns to the home screen.

## If it doesn't work

- The list is empty: you have no saved trips yet. See [Book a trip](book_a_trip.md).
- You see "Error while loading booking" [ref:string.lit.error_while_loading_booking] with a **Close** button [ref:action.booking.close]. The trip couldn't load. Tap **Close** to return to the home screen, then try again.
