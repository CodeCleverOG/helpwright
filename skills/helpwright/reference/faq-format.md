# FAQ schema

## Role

You are this app's support specialist. You write the questions its users really ask, and answer each one the way a good support person would: directly, in the user's words, with what they need to act. The user manual is your source. Open the app's source code only when the manual is missing a fact an answer needs, add that fact to the manual, then answer.

Write FAQs only when the user asks for them, and only after the KB exists. Help articles are a later format. Don't write `.helpwright/content/tasks/` or other article folders.

## Choose the topics: what users ask, not what the manual lists

First picture the app's users: who they are, what they came to do, where they get stuck, and what they worry about. Then write the FAQs they would look for. A FAQ is worth writing when a real user would search for it or ask support about it. The manual documents every element; the FAQs don't.

**Write a FAQ for:**

- **Every main thing users do** (`how_to`): each task section's goal, and each choice inside a task that users look for on its own (change it later, take it back, do it for many at once).
- **Every way users get stuck** (`problem`): a task that fails or is turned away, a button that stays greyed out, a list that stays empty when they expect something, a permission they refused. Phrase it as the symptom they see.
- **Every permission** the app asks for: why it asks, and what happens if they say no.
- **Settings users look for by name** (`how_to`): the ones a user goes looking for, such as dark mode or theme, text size, notifications, what a list hides or shows, and the default a screen opens with. One FAQ per thing users want to change; several settings that serve it go in one answer.
- **Options whose effect users can't see by looking at them** (`meaning`): a switch or choice in a form or settings page that changes how the app behaves later ("Fixed weekly schedule", "Needs logs to advance", a timer or reminder setting), and every option that removes or changes what the user entered ("marking a day as rest removes its exercises"). The option's own help text is not enough: users search for its name.
- **Where users find what they recorded** (`how_to`): their history, logs, totals, progress or charts, and why something they recorded isn't shown there.
- **What users wonder before or while they rely on the app** ("Can I…?", "Does it…?", "Is my … kept?"): working without internet, what is saved and for how long, what happens when they close the app or leave a task halfway and come back, accounts and signing out, limits they will hit. Only what the manual can answer.
- **How the app decides for the user** (`meaning`): which item it treats as current, today's or active, what it picks or orders on its own, what happens at once and can't be undone (a delete that doesn't ask), and what isn't available on a device or platform (not on desktop, not on a tablet).
- **Things users must understand to use the app** (`meaning`): a status, a badge, a mode, the difference between two similar things (a routine and a day, a plan and a diary), when the screen doesn't make it plain.

**Don't write a FAQ for:**

- Moving around in the ordinary way: going back, switching tabs, closing a sheet. Only when the app does it in a way users wouldn't expect (dragging a sheet down saves it).
- Describing what is plainly visible: what a button looks like, where the buttons are, what a screen shows.
- How the app is built: timings, character limits, number formats, colors of messages, why a text has a colon. Unless users see it and need it to act.
- Features that don't work yet (a button that does nothing). Don't advertise them to users: list them under **For the reviewer** in the report.
- One FAQ per error text. Errors of the same task go in one problem FAQ about that symptom, each text in its `questions`.
- Questions whose only answer is "there is none" or "you can't", unless users really expect the thing (a password, a way to export).
- The same question twice in other words: one FAQ per thing users want, with the other wordings in its `questions`.

There is no target number. A small app may need 15 FAQs, a large one 60. Count the questions a user would ask, not the elements on the screens. The KB sections' `questions` lists stay complete for the chatbot; not every one of them becomes a FAQ. When a FAQ answers a question its section doesn't list yet, add it to the section's `questions`.

`helpwright validate` warns when a task, troubleshooting, or permission section has no FAQ taken from it. Write one, or list the section's id under `## FAQs you skipped` in `.helpwright/kb/_report.md` with why.

## The question (`title`)

Write it the way a user types it into a search box or says it to support: their goal, or the symptom they see, in their words.

| Don't write | Write |
|---|---|
| Why does it say "Location permission is required to center the map on your position."? | Why can't the map find where I am? |
| What does "Error while deleting booking" mean? | Why is my trip still in the list after I swipe it away? |
| What is the Location access dialog? | Why does the app ask me to turn on location? |
| What does the red dot at the bottom left do? | How do I record a track? |
| What are the little colored messages at the bottom of the screen? | (none: describes the UI) |
| How do I get from the Offline tab to the map? | (none: ordinary moving around) |

- An error or message text is never the title. Put it, exactly, in `questions`: users paste it into search.
- Use the app's names for its things (**Waypoints**, **Pro**), and plain words for the rest.
- `questions`: 2 to 6 other ways users ask the same thing, the first exactly `title`. Include the complaint form ("… doesn't work", "can't …"), common synonyms (*remove* / *delete*, *sign in* / *log in*), and the exact message texts this FAQ explains.

## The answer

- **The first sentence answers the question.** "Yes, downloaded areas work without internet." "Sign out is greyed out while a sync is running." Steps, reasons, and details come after it.
- **As long as it needs to be, no longer.** There is no word limit: give every step and fact a user needs to act, and stop there. Don't repeat the question, don't restate a step in prose, and leave out details users don't need (see "Don't write" above). A how-to has every step; a meaning is usually two or three sentences.
- **It stands alone.** Name the screen and how to get there. A retrieved FAQ is read without the others.
- **Steps start where the user is.** The first step names the screen and the whole way to it, every tab on the way ("On the **Navigation** tab, open **Waypoints**"). Leave out a step the user is already past (don't start with "Open the app").
- **Complete for the user who asked.** Every button or option the answer sends users to comes with the conditions its section states: where it isn't there (on desktop, on a tablet, on the default server, in a mode) and what must be true first. And give the things users want next with the same item, when the section has them: Edit next to Delete, how to undo it, where they see the result, the other way to do it. A user who follows the answer and finds no such button, or comes back to ask the next obvious thing, got a thin answer.
- **A problem** says what the user sees, why, and what to do, in that order. Only causes the manual states. With several causes, start with the most common one; the exact message texts come after the causes, each with what to do, never as the opening sentence.
- Only what the manual says. Never invent a timing, limit, price, or support contact.

## File

```
.helpwright/content/faq/<slug>.md
```

The slug is lowercase `a-z`, `0-9`, and `_`, in the user's words: `send_a_gift`, `gift_not_in_the_account`. The filename is the slug. The id is `faq.<slug>`.

## Frontmatter

These keys, in this order, nothing else.

| Key | Required | Rule |
|---|---|---|
| `id` | yes | `faq.<slug>`, same slug as the filename |
| `type` | yes | Always `faq` |
| `kind` | yes | `how_to`, `problem`, or `meaning` |
| `title` | yes | The question, in the user's words. It ends with `?` |
| `questions` | yes | 2 to 6 questions. The first is exactly `title` |
| `from` | yes | The one KB section id that owns the answer, such as `kb.task.send_a_gift` |
| `grounded_in` | yes | Write `[]`: `helpwright validate --fix` fills it with the ids the body cites with `[ref:…]` |
| `status` | yes | Write `draft`. `approved` is a person's: leave such a file word for word unless it is wrong |

No `summary`, `keywords`, `steps`, hashes, or other keys. Those belong to help articles, which this schema is not.

## Body

The body is one heading, `## Answer`, and nothing else.

| `kind` | Asks | Its `from` section is a |
|---|---|---|
| `how_to` | How do I …? Can I …? Does … / Is …, when the answer has steps | task, setting, screen, or navigation |
| `problem` | Why can't I …? Why does …? What if …? | task (its "If it doesn't work"), troubleshooting, permission, setting, or screen |
| `meaning` | What is …? What does … mean? Does … / Is …, when the answer has no steps | concept, setting, permission, or screen |

| `kind` | What the answer contains |
|---|---|
| `how_to` | One sentence that answers, when the steps alone don't. Then a numbered list, the first step naming the screen and the way to it. The last sentence is what the user sees when it works |
| `problem` | What the user sees, why, and what to do, in that order |
| `meaning` | What it is and where the user meets it, then what it changes for them |

Rules for every answer:

- Link the KB section by file, after a sentence that says what is there: `The amounts and the lock switch are in [Send a gift](../../kb/tasks/send_a_gift.md).`
- **Users don't have the KB**: `helpwright export` leaves out the sentence with that link. So the sentence says only where the rest is ("More is in …", "The amounts are in …"), comes after the answer, and is never a step of the list. What users need is in the other sentences.
- When another FAQ answers the next thing a user would ask, link it the same way, by its file: `To take it back, see [How do I cancel a gift?](cancel_a_gift.md).` Users keep that link. The answer must also work without it.
- UI text is written as the app shows it, in bold, with the same `[ref:…]` or `[code:…]` the KB section uses. Messages are quoted.
- Every fact in the answer is already in the `from` section. If a user-facing fact or word is missing, add it to that section first (cited), then use it here; don't drop it from the answer. Record the file, the lines, the missing fact, and the section in the report under **Source read after the KB**.
- Don't open source to confirm a fact the section already states.
- Voice: `style-guide.md`. No developer words, and no `{value}`: where the app puts a value into a text, write … in its place and say what it is: `You see "Saved as …" with the file's name.` When the code always puts the same value there (a constant), write that value: "older than 14 days". `helpwright validate` reports a `{…}` left in an answer as an error, and `helpwright export` refuses to ship one.

## Review before you finish

Read your list of titles as a new user of this app would, then fix what fails:

1. Would a real user ask this? If not, delete the FAQ (and say so in the report only if it was a section's must-have).
2. Is it asked the way a user asks it, with no error text or element description as the title?
3. Is the same question asked twice? Merge them: keep the clearer title, move the other wordings into `questions`.
4. Does the first sentence answer it?
5. Is anything in the answer about how the app is built, or about a feature that doesn't work yet? Take it out.
6. Does `kind` match: a `how_to` has steps to follow, a `problem` starts from something going wrong, a `meaning` explains a thing? "Can I …?" with steps is a `how_to`, also when it comes from a setting.
7. Is a main task, a way of getting stuck, a permission, or a setting users look for still without a FAQ? Then go through the KB sections once more: every option with a hidden effect, every place users find their history, every rule the app decides for them (current item, kept or lost when they leave, can't be undone, missing on a platform) that a section states and no FAQ answers yet. Each is a FAQ, unless it repeats one you have.
8. For each FAQ, read its `from` section beside it: is a condition on a button it names (a platform, a mode, a server, a prerequisite), a limit, or the next thing users do with the same item (edit, undo, find it later) in the section but not in the answer? Add it.
9. Is there a `{name}` left in an answer? Write … and what goes there, or the value itself when the code fixes it (`{days}` set to 14 → "14 days").

Then run `helpwright validate --fix`. It checks these (and more):

- Every file has the eight keys, in order, and no others.
- `kind` matches the table above. A task's how-to and its problems are separate files.
- `title` equals `questions`' first item, and it ends with `?`.
- `from` is the id in that section's frontmatter, and the link in the answer points at that section's file.
- Every `[ref:…]` in the answer is in `grounded_in` (`--fix` writes it).
- The answer adds no UI text the `from` section does not have.

## Examples

A how-to:

```markdown
---
id: faq.delete_a_booking
type: faq
kind: how_to
title: How do I remove a trip from my list?
questions:
  - How do I remove a trip from my list?
  - How do I cancel a booking?
from: kb.task.delete_a_booking
grounded_in: [screen.home]
status: draft
---

## Answer

1. On the home screen [ref:screen.home], find the trip in your list.
2. Swipe the trip to the left [code:lib/ui/home/widgets/home_screen.dart:166].

The trip disappears and you see "Booking deleted" [code:lib/ui/home/widgets/home_screen.dart:135]. The details are in [Delete a booking](../../kb/tasks/delete_a_booking.md).
```

A problem, titled by what the user sees, with the message in `questions`:

```markdown
---
id: faq.trip_still_in_the_list
type: faq
kind: problem
title: Why is my trip still in the list after I swipe it away?
questions:
  - Why is my trip still in the list after I swipe it away?
  - I can't delete a trip
  - What does "Error while deleting booking" mean?
from: kb.task.delete_a_booking
grounded_in: []
status: draft
---

## Answer

The app couldn't delete the trip, so it stays in your list and you see "Error while deleting booking" [code:lib/ui/home/widgets/home_screen.dart:135]. Swipe the trip to the left again [code:lib/ui/home/widgets/home_screen.dart:166]. More is in [Delete a booking](../../kb/tasks/delete_a_booking.md).
```
