---
id: kb.screen.home
type: screen
title: Home screen
summary: The home screen lists your saved trips, lets you open, delete or start a trip, and has the sign-out button.
questions:
  - What is on the home screen?
  - Why is my list of trips empty?
  - Why does the home screen say "Error while loading home"?
grounded_in: [action.home.button, action.home.book_new_trip, string.lit.error_while_loading_home, action.home.try_again, screen.home]
open_questions: []
status: draft
---

## What it's for

The home screen is where the app opens when you are signed in. It shows your saved trips.

## How to get here

It opens when you start the app while signed in, after you sign in, and when you tap the house button on the other screens (see [Moving around the app](../navigation.md)). Signing out takes you away from it to the [Sign in screen](login.md).

## What's on it

From top to bottom:

- Your profile picture at the left and, at the right, a square button with a logout icon [ref:action.home.button]. These two and the heading below show once your account details have loaded. Tapping the logout icon signs you out ([Sign out](../tasks/sign_out.md)).
- A large heading that says whose trips these are: your name followed by 's Trips [code:lib/ui/home/widgets/home_title.dart:49].
- Your list of trips. Each trip shows its destination name and its dates [code:lib/ui/home/widgets/home_screen.dart:190]. Tap a trip to open it ([Open a saved trip](../tasks/open_a_saved_trip.md)). Swipe a trip from right to left to delete it ([Delete a trip](../tasks/delete_a_trip.md)). When you have no trips, the list is simply empty: there is no message.
- At the lower right, the **Book New Trip** button with a map-pin icon [ref:action.home.book_new_trip]. It starts planning a trip ([Book a trip](../tasks/book_a_trip.md)).

While the screen loads you see a spinning progress circle. If loading fails you see "Error while loading home" [ref:string.lit.error_while_loading_home] with a **Try again** button [ref:action.home.try_again] that loads the screen again.

## Where it leads

- **Book New Trip** [ref:action.home.book_new_trip] opens the [Search form screen](search_form.md).
- A trip opens the [Trip screen](booking.md).
- The logout icon takes you to the [Sign in screen](login.md).
