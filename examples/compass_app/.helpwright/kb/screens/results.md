---
id: kb.screen.results
type: screen
title: Results screen
summary: The results screen is the second step of planning a trip and shows destination cards for your search, one of which you tap to continue.
questions:
  - What are the pictures on the results screen?
  - How do I change my search from the results screen?
  - Why does the results screen say "Error while loading destinations"?
grounded_in: [string.lit.continent_value_guests_guests, string.lit.search_destination, action.results.button, action.results.button_2, action.results.button_4, string.lit.error_while_loading_destinations, action.results.try_again, screen.results, string.lit.search]
open_questions: []
status: draft
---

## What it's for

This screen shows destinations that match your search. You pick one to continue planning.

## How to get here

On the [Search form screen](search_form.md), choose a continent, dates and guests, then tap **Search** [ref:string.lit.search].

## What's on it

From top to bottom:

- A search bar summarizing your search as the continent, your dates and "Guests:" followed by the number of guests [ref:string.lit.continent_value_guests_guests]. If a part of your search is missing, it shows "Search destination" [ref:string.lit.search_destination] instead. Tap the bar to go back to the [Search form screen](search_form.md) and change your search [ref:action.results.button]. Beside it is a house-shaped button to the [Home screen](home.md) [ref:action.results.button_2].
- A grid of destination cards, two to a row. Each card is a picture with the destination's name in capital letters and its tags on it. Tap a card to choose that destination [ref:action.results.button_4]. If a picture can't load, the card shows an error icon [code:lib/ui/results/widgets/result_card.dart:28].

While destinations load you see a spinning progress circle. If loading fails you see "Error while loading destinations" [ref:string.lit.error_while_loading_destinations] and a **Try again** button [ref:action.results.try_again].

## Where it leads

- A card opens the [Activities screen](activities.md). If saving fails, you see an error: see [Book a trip](../tasks/book_a_trip.md).
- Going back or tapping the search bar takes you to the [Search form screen](search_form.md), where your earlier continent, dates and guests are still filled in [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:116].
