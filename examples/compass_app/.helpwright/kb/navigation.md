---
id: kb.navigation
type: navigation
title: Moving around the app
summary: The app has no tabs or side menu; you move forward through the trip-planning screens with buttons and return home with the house button.
questions:
  - How do I get back to the home screen?
  - How do I go back a step when planning a trip?
  - Where does the app open?
grounded_in: [screen.home, action.home.book_new_trip]
open_questions: []
status: draft
---

## Where the app opens

The app opens on the [Home screen](screens/home.md) when you are signed in. When you are signed out, it opens the [Sign in screen](screens/login.md) instead [ref:screen.home].

## Moving between parts

- From the home screen, **Book New Trip** [ref:action.home.book_new_trip] starts planning a trip, which goes through four screens in order: [Search form](screens/search_form.md), [Results](screens/results.md), [Activities](screens/activities.md), and then the [Trip screen](screens/booking.md) once you confirm.
- Tapping a trip in your list opens it on the [Trip screen](screens/booking.md).
- The Search, Results and Activities screens and the Trip screen each have a house-shaped button that takes you straight to the home screen [code:lib/ui/core/ui/home_button.dart:47].

## Going back

- On the Search form screen, going back (the system back gesture or button) takes you to the home screen [code:lib/ui/search_form/widgets/search_form_screen.dart:33].
- On the Results screen, going back takes you to the Search form [code:lib/ui/results/widgets/results_screen.dart:50]. Tapping the search bar at the top does the same [code:lib/ui/results/widgets/results_screen.dart:137].
- On the Activities screen, going back takes you to the Results screen [code:lib/ui/activities/widgets/activities_screen.dart:54].
- On the Trip screen, going back always takes you to the home screen [code:lib/ui/booking/widgets/booking_screen.dart:42].
