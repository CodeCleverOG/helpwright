---
id: faq.search_button_greyed_out
type: faq
kind: problem
title: Why is the Search button greyed out?
questions:
  - Why is the Search button greyed out?
  - I can't tap Search
  - Search doesn't work
from: kb.task.book_a_trip
grounded_in: [action.search_form.button_3, action.search_form.when, action.search_form.add_guests, string.lit.search]
status: approved
---

## Answer

**Search** stays greyed out until you have chosen a continent, dates and at least one guest [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:38]. Tap a continent picture [ref:action.search_form.button_3], tap the **When** row to choose dates [ref:action.search_form.when], and tap the plus (+) button [ref:action.search_form.add_guests] beside the guest number so the number is at least 1. When all three are set, **Search** [ref:string.lit.search] turns on. More is in [Book a trip](../../kb/tasks/book_a_trip.md).
