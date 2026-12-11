---
id: faq.book_a_trip
type: faq
kind: how_to
title: How do I book a trip?
questions:
  - How do I book a trip?
  - How do I plan a new trip?
from: kb.task.book_a_trip
grounded_in: [action.home.book_new_trip, action.search_form.button_3, action.search_form.when, string.lit.who, action.search_form.add_guests, string.lit.search, action.results.button_4, action.activities.on_changed, action.activities.confirm]
status: approved
---

## Answer

You plan a trip in four steps, starting from your home screen.

1. On the home screen, tap **Book New Trip** [ref:action.home.book_new_trip].
2. Tap one of the continent pictures to choose it [ref:action.search_form.button_3].
3. Tap the **When** row [ref:action.search_form.when] and choose a start and end day in the date picker. You can only choose days from today up to one year ahead [code:lib/ui/search_form/widgets/search_form_date.dart:34].
4. On the **Who** row [ref:string.lit.who], tap the plus (+) button once for each guest [ref:action.search_form.add_guests].
5. Tap **Search** [ref:string.lit.search] and tap the card of the destination you want [ref:action.results.button_4].
6. Tick each activity you want [ref:action.activities.on_changed] and tap **Confirm** [ref:action.activities.confirm].

Your new trip opens with the destination, dates and your chosen activities, and it is added to your list on the home screen. The whole way is in [Book a trip](../../kb/tasks/book_a_trip.md).
