---
id: kb.task.book_a_trip
type: task
title: Book a trip
summary: Start from Book New Trip on the home screen, search by continent, dates and guests, pick a destination, choose activities and tap Confirm.
questions:
  - How do I book a trip?
  - How do I plan a new trip?
  - Why is the Search button greyed out?
  - Why is the Confirm button greyed out?
  - What does "Error while saving itinerary" mean?
  - What does "Error while saving activities" mean?
  - Can I change my search after I see the results?
  - Where does my trip go after I confirm?
grounded_in: [action.home.book_new_trip, action.search_form.button_3, action.search_form.when, string.lit.who, action.search_form.add_guests, action.search_form.remove_guests, string.lit.search, action.results.button_4, action.activities.on_changed, action.activities.confirm, string.lit.error_while_loading_continents, string.lit.error_while_loading_destinations, string.lit.error_while_loading_activities, message.search_form.error_while_saving_itinerary, message.activities.error_while_saving_activities, string.lit.error_while_loading_booking, action.booking.try_again]
open_questions: []
status: draft
---

## Goal

Plan and save a new trip.

## Before you start

You need to be signed in ([Sign in](sign_in.md)).

## Steps

1. On the [Home screen](../screens/home.md), tap **Book New Trip** [ref:action.home.book_new_trip]. The [Search form screen](../screens/search_form.md) opens.
2. Tap one of the continent pictures to choose it [ref:action.search_form.button_3]. Tap it again to clear it.
3. Tap the **When** row [ref:action.search_form.when] and choose a start and end day in the date picker. You can only choose days from today up to one year ahead [code:lib/ui/search_form/widgets/search_form_date.dart:34].
4. On the **Who** row [ref:string.lit.who], tap the plus (+) button [ref:action.search_form.add_guests] once for each guest. The minus (−) button [ref:action.search_form.remove_guests] removes one.
5. Tap **Search** [ref:string.lit.search]. It is greyed out until you have a continent, dates and at least one guest [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:38]. The [Results screen](../screens/results.md) opens.
6. Tap the card of the destination you want [ref:action.results.button_4]. The [Activities screen](../screens/activities.md) opens.
7. Tick the checkbox of each activity you want [ref:action.activities.on_changed].
8. Tap **Confirm** [ref:action.activities.confirm]. It is greyed out until you have ticked at least one activity [code:lib/ui/activities/widgets/activities_screen.dart:175].

## Result

The [Trip screen](../screens/booking.md) opens with your new trip: destination, dates and the activities you chose [ref:action.activities.confirm]. The trip is saved and appears in your list on the Home screen ([Open a saved trip](open_a_saved_trip.md)).

To change your search part way, go back: from the Results screen, tap the search bar at the top or go back to return to the search form, where your earlier choices are still filled in [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:116]. From the Activities screen, the back button returns to the results.

## If it doesn't work

- **Search** stays greyed out: one of the continent, the dates or the guests is still missing, or the guest number is 0 [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:38].
- You see "Error while loading continents" [ref:string.lit.error_while_loading_continents] instead of the continents, "Error while loading destinations" [ref:string.lit.error_while_loading_destinations] instead of the results, or "Error while loading activities" [ref:string.lit.error_while_loading_activities] instead of the activities. The list couldn't load. Tap the **Try again** button under the text.
- You see "Error while saving itinerary" [ref:message.search_form.error_while_saving_itinerary] when you tap **Search** or a destination card. Your choices couldn't be saved and you stay on the screen. On the search form the message has a **Try again** button; on the results screen, tap the card again.
- You see "Error while saving activities" [ref:message.activities.error_while_saving_activities] when you tap **Confirm**. The trip couldn't be saved and you stay on the Activities screen. Tap **Try again** on the message or **Confirm** again.
- The trip screen shows "Error while loading booking" [ref:string.lit.error_while_loading_booking] right after you confirm. Tap **Try again** [ref:action.booking.try_again].
