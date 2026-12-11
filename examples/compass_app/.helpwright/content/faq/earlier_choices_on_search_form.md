---
id: faq.earlier_choices_on_search_form
type: faq
kind: meaning
title: Why does the search form already have my earlier choices?
questions:
  - Why does the search form already have my earlier choices?
  - How do I start a search from scratch?
from: kb.screen.search_form
grounded_in: [action.search_form.remove_guests]
status: approved
---

## Answer

The search form shows what you chose last time [code:lib/ui/search_form/view_models/search_form_viewmodel.dart:116]. To start fresh, tap the selected continent again to clear it [code:lib/ui/search_form/widgets/search_form_continent.dart:147], choose new dates, and use the minus (−) button [ref:action.search_form.remove_guests] beside the guest number to lower the guest count. Signing out also clears your search. More is in [Search form screen](../../kb/screens/search_form.md).
