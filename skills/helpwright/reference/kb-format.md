# The KB format

The KB is the app's **user manual**: it explains every screen, task, setting, permission and problem the way a user needs it. Its readers are **AI models**: agents write the help articles and FAQs from it, and the support chatbot retrieves a few of its sections to answer each user's question. So every section must be **true, complete, and understandable on its own** (it names its screen, how to get there, and the conditions that apply). The fixed format exists for these readers: the same headings in every section of a type, facts before prose, one topic per section.

This file fixes the *format*. **You decide which sections to write**, as a technical writer would, following the rule below.

## One home per fact

Every fact has **exactly one section that owns it** and states it in full: its words, its limits, its conditions. Any other section that needs it says it in **one sentence** and links to the owner. Repeating details costs tokens, makes several sections go stale when one fact changes, and fills the chatbot's few retrieved sections with copies of each other.

| Section | Owns |
|---|---|
| `screen` | What's on a page or tab: its buttons, fields, texts, empty states, **and the sheets, dialogs and panels it opens** (their parts too). Not the error messages of a form or button: those belong to the task, and the screen links to it |
| `task` | How to do one thing: the steps, the choices made on the way (including form options such as a "lock" switch), the result **with every visible side effect**, and **what goes wrong** (its error messages, why, how to fix) |
| `concept` | What an app word means and what it's for. Where it changes (earned, spent) is one line each, linking the task that owns the detail |
| `setting` | A **lasting** preference that changes how the app behaves later. A choice made inside one form is part of its task, not a setting |
| `permission` | A device permission: why, when, what happens if refused |
| `troubleshooting` | A problem **not tied to one task** ("my changes are gone after restarting"). A task's own errors stay in the task |
| `navigation` | How to move around: where the app opens, tabs, drawers, role or account homes, back |
| `overview` | What the app is for, its roles, and its **main areas**, each with its screens and tasks |
| `limitations` | What users can't do, and what stays unknown, in users' words |

Example (a gift-sending app): the Gifting tab and its gift sheet are **one** `screen` section; sending a gift, the lock switch, the confirmation, and what goes wrong are **one** `task` section; "locked goals" is a `concept`. There is no feature section, no separate sheet section, no setting for the lock switch, and no error section for the gift form.

## Layout

```
.helpwright/kb/
  overview.md                      kb.overview          (exactly one)
  navigation.md                    kb.navigation        (exactly one)
  limitations.md                   kb.limitations       (exactly one)
  screens/<slug>.md                kb.screen.<slug>
  tasks/<slug>.md                  kb.task.<slug>
  concepts/<slug>.md               kb.concept.<slug>
  settings/<slug>.md               kb.setting.<slug>
  permissions/<slug>.md            kb.permission.<slug>
  troubleshooting/<slug>.md        kb.troubleshooting.<slug>
  _report.md                       your run report (not part of the manual)
```

- One section per file. The file name is the id's last part.
- **Slugs** are lowercase `a-z`, `0-9` and `_`, in the user's terms: `kb.task.book_a_trip`, not `kb.task.booking_submit`. A screen section reuses the artifact screen's slug (`screen.search_form` → `kb.screen.search_form`).
- A page the artifacts don't have (you found it in the code) gets a slug from its class name without the `Screen`/`Page`/`View` suffix, like Helpwright's ids.
- **Which artifact screens get a `screen` section:** pages and tabs (`type` `page` and `tab`). Drawers go in `navigation`. Dialogs and sheets go in the screen section of the page that opens them; one opened from several pages lives in the first page users meet it on, and the others link there. A shell (the frame holding a tab bar) is described in `navigation`, not as a screen.

## Frontmatter

Short: these keys, in this order, nothing else.

```yaml
---
id: kb.task.send_a_gift
type: task
title: Send a gift                  # the user's words, sentence case
summary: On the Gifting tab, pick an amount and a destination, add a note, and send it now or lock it.
area: Gifting                       # the main area it belongs to (as named in the overview); leave out if none
questions:                          # every question it answers, in users' own words
  - How do I send money to my grandchild?
  - Can I make a gift wait until a parent releases it?
  - Why is my gift not in the account yet?
grounded_in: []                     # leave it empty: helpwright validate --fix fills it
open_questions: []                  # what neither the artifacts nor the code settled
status: draft                       # always draft; only the user approves
---
```

- `summary`: one sentence that answers the section's main question, naming the screen.
- `questions`: what a user would type into a help search or a chat, not section headings. List every different question the section answers, not only the main one: each choice (make, change, take back), limit, greyed-out button, error, empty or failed list, and where the result goes. A `screen` section lists what users ask about the screen itself and no task answers (it may have none, `[]`); a `task`, `concept`, `setting`, `permission`, or `troubleshooting` section always has some. Each question must be answerable from this section alone: the FAQ and the chatbot start from it. If the section can't answer it, add the missing fact or drop the question. These lists are for the chatbot and search, so they are complete; the FAQs are a smaller set chosen from them by what users really ask (`faq-format.md`).
- `grounded_in`: **write `[]`.** `helpwright validate --fix` fills it with the ids the body cites with `[ref:…]`, plus a screen section's own screen. Never edit it and never copy hashes: Helpwright records each fact's hashes in `.helpwright/content.lock` itself.

Don't list what you read in the code or which sections you link: Helpwright collects the body's `[code:…]` citations and links itself.

## Body

The body starts with the type's headings, in order, as `##` headings. Leave out a heading only where its row says so; never add others (use `###` under them if you need structure).

| Type | Headings |
|---|---|
| `overview` | What the app is for · Who uses it (leave out if one kind of user) · Main areas · Signing in (leave out if none) |
| `navigation` | Where the app opens · Moving between parts · Going back |
| `screen` | What it's for · How to get here · What's on it · Where it leads |
| `task` | Goal · Before you start (leave out if nothing) · Steps · Result · If it doesn't work |
| `concept` | What it means · Where you meet it |
| `setting` | What it changes · Where to find it · Options |
| `permission` | Why the app asks · When it asks · If you say no |
| `troubleshooting` | What you see · Why it happens · How to fix it |
| `limitations` | Left out on purpose · Unknowns · Not reachable |

Rules for the body:

- **Short and literal.** Facts before explanation. One fact per sentence or bullet. Plain words, second person, present tense (`reference/style-guide.md`).
- **`Main areas`** (overview): one bullet per area users would name ("Approvals", "Gifting"): what it is in one sentence, and links to its screens and tasks. This replaces separate feature sections.
- **`What's on it`** lists the screen's parts **top to bottom** as bullets: what each shows or does, and when it's shown if not always, including its empty state and messages. A form's or button's error messages are its task's: list the field or button and link to the task ("If sending fails, see [Send a gift](../tasks/send_a_gift.md)."). Each sheet, dialog or panel the screen opens gets a `###` heading here with its own parts.
- **`Steps`** is a numbered list, one action per step. The first step names the screen **and the whole way to it**, every tab on the way ("On the **Navigation** tab, open **Waypoints**", not "On the **Waypoints** tab", when Waypoints is inside Navigation); every later step happens where the previous one led.
- **`Result`** says everything users can see change afterwards, wherever it shows: the confirmation, the new item in a list, a notification someone else gets, a count that goes up, an entry in another tab. A user-visible rule you found in the action's `reaches` (a limit, a lock, who can do it, what a number becomes) goes here or under **If it doesn't work**, cited `[code:…]`. Don't name the function.
- **`If it doesn't work`**: one bullet per problem: what users see, why, and how to fix it. This is the only place a task's error messages are written out.
- **Cite each UI fact once**, right after it: `[ref:<artifact id>]` for what the artifacts show, `[code:<file>:<line>]` for what you read in the code (path relative to the app root). **Every UI text gets one at its first mention in the section**, even one you cited in another section; later mentions in the same section need none. A sentence with no UI fact needs no citation. Don't stack the same citation on every sentence. When the artifacts have the text, cite the fact, not the code line that holds it. A `screen` section is about its own screen already: don't cite it just to cover it.
- **Link other sections** with a normal Markdown link whose text is the section's title, after a sentence that says what's there: `A parent then approves or denies it on the **Approvals** tab ([Approve or deny a request](../tasks/approve_or_deny_a_request.md)).` The target is the section's **file, relative to the section you're writing** (`../tasks/sign_in.md` from a screen, `sign_in.md` from another task, `tasks/sign_in.md` from `overview.md`), so the link opens in an editor. Never link by id (`kb.task.sign_in` is not a file). A bare "See X" gives the chatbot nothing when it retrieves this section alone.
- **Unknowns** are written where they matter, as "Unknown: …", and listed in `open_questions`. Read the constant or function that decides it first; never guess.
- **No developer talk.** Flags, registered routes, code that nothing uses, what the scan listed: none of it goes in the manual, not even in `limitations`. Put it in `_report.md`. Avoid developer words too ("Words to avoid" in `reference/style-guide.md`): "while the app is open", not "this session"; "until you close the app", not "in memory".

## UI text

Write the words the app shows **as it shows them, in bold, followed by their citation**:

| What | Write |
|---|---|
| A button, tab or field label | `Tap **Approve** [ref:action.approval_desk.approve].` |
| A tab, or a screen named by the button that opens it | `the **Map** tab [ref:action.home.map]`: cite the tab or button, whose words these are, not the screen |
| A screen title | `the **Approval Desk** screen [ref:screen.approval_desk]` |
| A field's hint | `the hint **Add a note** [ref:field.send_gift.message]` |
| A part of a long message | In quotes, at least three words, as written: `"removed from this device" [ref:…]` |
| A message | `You see "Queue is clear." [ref:message.approval_desk.queue_is_clear]` (in quotes, not bold) |
| Text you found only in the code | `**Queue locked gift** [code:lib/…/send_gift_sheet.dart:285]` |

- The text must be **exactly** the artifact's text in the default locale (`strings/<default locale>.json`): same words, same capitals. Helpwright checks it against the cited id, replaces it when the app's text changes, and renders it in each locale from the id.
- **Icon only** (`label: null`, an `icon`, no `unresolved`): describe the icon in plain words and where it is: "the plus (+) button at the lower right" [ref:…].
- **Data** (a user's name, a list item): describe what it is ("each trip's destination"), never an example value.
- **Text that depends on the state** (a button that reads **Send gift** or **Queue locked gift**): give each version and when it shows. The artifacts list every version in the action's `label_variants`; cite the action.

## Coverage

The manual is complete when **every** page and tab screen, flow, error message and permission in the artifacts is in the `grounded_in` of some section, or cited in `limitations` with why it's left out (a page or tab is covered by its own `screen` section; a dialog or sheet is covered by its page's section; a flow is covered by citing the action that completes it). What is not for users at all (a debug page, an error only developers see) is listed under **Left out of the manual** in `_report.md` instead. `helpwright validate` checks this. Also cover what you found in the code because it changes what users can see or do. Those sections cite `[code:…]`. A gap you judged was not user-facing stays out of the manual; the report lists it.

## The limitations section

In users' words:

- **Left out on purpose:** what the manual doesn't describe and why, in user terms ("the News tab shows only a coming-soon card").
- **Unknowns:** every open question from every section, with the section id.
- **Not reachable:** screens users can't get to, if a user could still hear of them.

## A full example

```markdown
---
id: kb.task.delete_a_booking
type: task
title: Delete a booking
summary: On the home screen, swipe a trip to the left in your list of trips to delete it.
area: Bookings
questions:
  - How do I cancel a booking?
  - How do I remove a trip from my list?
  - What does "Error while deleting booking" mean?
grounded_in: [screen.home]
open_questions: []
status: draft
---

## Goal

Remove a trip you no longer want from your list of trips.

## Steps

1. On the home screen [ref:screen.home], find the trip in your list of trips.
2. Swipe the trip to the left [code:lib/ui/home/widgets/home_screen.dart:166].

## Result

The trip disappears from the list and you see "Booking deleted" [code:lib/ui/home/widgets/home_screen.dart:135].

## If it doesn't work

- You see "Error while deleting booking" and the trip stays in your list [code:lib/ui/home/widgets/home_screen.dart:135]. The app couldn't delete it. Swipe it again.
```
