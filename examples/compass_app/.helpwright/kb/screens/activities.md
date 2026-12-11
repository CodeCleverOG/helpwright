---
id: kb.screen.activities
type: screen
title: Activities screen
summary: The activities screen is the third step of planning a trip, where you tick the activities you want and tap Confirm to save the trip.
questions:
  - How do I choose activities for my trip?
  - Why is the Confirm button greyed out?
  - What do Daytime and Evening mean?
grounded_in: [action.activities.button, string.lit.activities, action.activities.button_2, string.lit.daytime, string.lit.evening, action.activities.on_changed, action.activities.confirm, string.lit.error_while_loading_activities, action.activities.try_again, screen.activities]
open_questions: []
status: draft
---

## What it's for

This screen lists activities at the destination you chose. You tick the ones you want and confirm to save the trip.

## How to get here

On the [Results screen](results.md), tap a destination card.

## What's on it

From top to bottom:

- A top row with a back button at the left [ref:action.activities.button], the title **Activities** [ref:string.lit.activities], and a house-shaped button at the right that takes you to the [Home screen](home.md) [ref:action.activities.button_2]. The back button takes you to the [Results screen](results.md).
- A list of activities in two groups, each under its heading: **Daytime** [ref:string.lit.daytime] and **Evening** [ref:string.lit.evening]. A heading only shows when its group has activities. Each activity shows a picture, whether it is a daytime or evening activity, its name, and a checkbox. Tick or untick the checkbox to choose or unchoose the activity [ref:action.activities.on_changed].
- A bar at the bottom that counts what you have chosen as a number followed by "selected" [code:lib/ui/core/localization/applocalization.dart:37], and the **Confirm** button [ref:action.activities.confirm]. **Confirm** is greyed out until you have ticked at least one activity [code:lib/ui/activities/widgets/activities_screen.dart:175].

While activities load you see a spinning progress circle. If loading fails you see "Error while loading activities" [ref:string.lit.error_while_loading_activities] and a **Try again** button [ref:action.activities.try_again].

## Where it leads

- **Confirm** saves the trip and opens the [Trip screen](booking.md). If saving fails, see [Book a trip](../tasks/book_a_trip.md).
- Going back takes you to the [Results screen](results.md).
