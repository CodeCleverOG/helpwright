---
id: kb.screen.search_form
type: screen
title: Search form screen
summary: The search form screen is the first step of planning a trip, where you pick a continent, dates and number of guests, then search.
questions:
  - What do I fill in to search for a trip?
  - Why do I see my earlier choices on the search form?
  - Why is the Search button greyed out?
grounded_in: [action.home.book_new_trip, string.lit.search_destination, action.search_form.button_2, action.search_form.button_3, string.lit.error_while_loading_continents, action.search_form.try_again, action.search_form.when, string.lit.add_dates, string.lit.who, action.search_form.remove_guests, action.search_form.add_guests, string.lit.search, screen.search_form]
open_questions: []
status: draft
---

## What it's for

This screen is the first step of planning a trip. You choose where, when and for how many people, then search for destinations.

## How to get here

On the [Home screen](home.md), tap **Book New Trip** [ref:action.home.book_new_trip].

## What's on it

From top to bottom:

- A search bar at the top showing the hint "Search destination" [ref:string.lit.search_destination] with a magnifier icon. It is only a display here: tapping it does nothing [code:lib/ui/core/ui/search_bar.dart:19]. Beside it is a house-shaped button that takes you to the [Home screen](home.md) [ref:action.search_form.button_2].
- A row of pictures of continents that scrolls sideways. Tap a continent to choose it [ref:action.search_form.button_3]; the other continents fade out. Tap the same continent again to clear your choice [code:lib/ui/search_form/widgets/search_form_continent.dart:147]. While continents load you see a spinning progress circle. If they fail to load you see "Error while loading continents" [ref:string.lit.error_while_loading_continents] and a **Try again** button [ref:action.search_form.try_again].
- A **When** row [ref:action.search_form.when]. It shows **Add Dates** [ref:string.lit.add_dates] until you choose dates, and then the dates you chose. Tap it to open a date range picker that allows any days from today to one year from today [code:lib/ui/search_form/widgets/search_form_date.dart:34].
- A **Who** row [ref:string.lit.who] with a minus (−) button, a number, and a plus (+) button [ref:action.search_form.remove_guests]. The plus button [ref:action.search_form.add_guests] adds one guest; the minus button removes one. The number never goes below 0 [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:75].
- At the bottom, the **Search** button [ref:string.lit.search]. It is greyed out until you have chosen a continent, dates and at least one guest [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:38].

When you come back to this screen, it shows what you chose last time [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:116].

## Where it leads

- **Search** opens the [Results screen](results.md). If saving your choices fails, you see an error: see [Book a trip](../tasks/book_a_trip.md).
- Going back, or the house button, takes you to the [Home screen](home.md).
