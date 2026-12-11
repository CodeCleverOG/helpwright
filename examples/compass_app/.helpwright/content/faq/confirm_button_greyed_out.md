---
id: faq.confirm_button_greyed_out
type: faq
kind: problem
title: Why is the Confirm button greyed out?
questions:
  - Why is the Confirm button greyed out?
  - I can't save my trip
  - Confirm doesn't work
from: kb.screen.activities
grounded_in: [action.activities.confirm, action.activities.on_changed]
status: approved
---

## Answer

**Confirm** [ref:action.activities.confirm] is greyed out until you have ticked at least one activity [code:lib/ui/activities/widgets/activities_screen.dart:175]. Tick the checkbox of an activity you want [ref:action.activities.on_changed]; the bar at the bottom counts how many you have chosen, and **Confirm** turns on once the count is 1 or more. More is in [Activities screen](../../kb/screens/activities.md).
