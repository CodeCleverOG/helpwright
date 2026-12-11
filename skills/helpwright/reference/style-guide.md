# Help article style guide

You are writing for the people who **use** the app, not for its developers. Accuracy beats completeness: a text that says less but is always true is better than one that guesses. It applies to the KB (the user manual) and to FAQs. Help articles use the same voice; their format comes later.

FAQs, when asked for, follow `reference/faq-format.md`: the questions users really ask, answered first sentence first, as long as the answer needs and no longer, from one KB section. UI text is written as the KB writes it (the words in bold, then the citation), not as an article placeholder.

## The one rule: only what the app shows

Every fact about the app comes from the artifacts (`.helpwright/artifacts/`), which come from the code, or from source you opened because a gap would change what users can see or do, cited as `file:line`. If a fact isn't in either, it isn't in the text.

- **Never invent UI:** no button, screen, menu, setting or message that the artifacts or the cited code don't show.
- **Never invent behaviour:** no timings ("within 5 minutes"), limits, prices, emails, sync, notifications or "contact support" unless the artifacts, the code or a policy states them.
- **Data-driven items are unknown:** the code shows *that* there is a list of destinations, not *which* ones. Say "pick a destination", never "pick Japan".
- **Unsure? Leave it out,** and write it as an open question (in the KB section, and in your reply) so a human can decide.

## Voice

- Second person, present tense, active: "Tap **Search**." Not "The user should tap…" or "You will need to…".
- Plain words. Write *trip*, not *itinerary config*; *sign in*, not *authenticate*; *list*, not *sliver*. No code names, class names, routes or file names, ever.
- Short sentences, one action per step. American English, sentence case for titles.
- Neutral and calm. No marketing ("easily", "seamlessly"), no blame ("you forgot to…"), no exclamation marks.

### Words to avoid

Users don't know how the app is built. Say what they see instead:

| Don't write | Write |
|---|---|
| session, this session | while the app is open, until you close the app |
| in memory, cached, stored locally, persisted | kept until you close the app, kept on this device (whichever the code shows) |
| state, reset the state | what the screen shows, goes back to how it started |
| route, page stack, pop | screen, go back |
| declares, the code, the app's manifest | what the user sees or is asked |
| widget, component, modal, overlay, toast | button, panel, sheet, dialog, message |
| flag, enabled, mock, demo data, backend, API, request fails | (say what users see: "the button is greyed out", "you see …") |
| null, empty string, invalid value | nothing entered, left blank |

The app's own text, written as it shows it, is exempt: if a screen says **Demo mode**, write **Demo mode**.

## UI text

- UI text is written **exactly as the app shows it**, in bold: **Book New Trip**, **Search**. In articles it's a placeholder (`{label:…}`), which renders the app's text in every locale. In the KB it's the text followed by its citation (`reference/kb-format.md`).
- Elements without text are described by what they look like and where they are: "the house icon at the top right", "the minus (−) button". Use the icon's plain name, never its code name (`home_outlined`).
- Messages are quoted in full, in quotation marks: "Error while loading booking".
- Gestures: *tap*, *swipe left*, *scroll*. Use *swipe* only when the app uses a swipe.

## Structure per type

Facts go in the structured fields (`steps`, `result`), which are validated. The body is a short intro or note of **about 80 words at most** and states no UI facts that aren't also in a step.

| Type | Title | Parts |
|---|---|---|
| `task` | Verb first: "Share a trip" | When or why you'd do it (1 sentence) → requirements ("you need to be signed in") → steps → what you see at the end → "If it doesn't work", linking the matching troubleshooting article |
| `troubleshooting` | The symptom in the user's words: "The Search button is greyed out" | What you see → why it happens (only causes the code shows) → how to fix it, as steps → what to do if it still happens, without promising support the app doesn't offer |
| `reference` | The thing: "The home screen" | What it's for → what's on it, top to bottom → where it leads |
| `feature`, `concept` | The name users use | What it is → what you can do with it, linking the task articles |

- **One article, one intent.** "Book a trip" and "Delete a booking" are two articles.
- **Steps start where the user is.** The first step names the screen: "On the home screen, tap…". Every later step happens on the screen the previous step led to.
- A step's `result` says what the user sees next: a screen, a message, an enabled button.
- **Conditions** go before the steps or inside the step they affect. Use the plain form: "Only on Android", "If you haven't added any guests, **Search** stays greyed out".

## Questions and keywords

`questions` decide whether the help bot finds the article, so they matter as much as the text.

- 5–8 questions, in **customers' words**, including how people complain ("button doesn't work", "can't log in", "stuck on…") and the synonyms they use (*log in* / *sign in*, *delete* / *remove*, *trip* / *booking*).
- No app-internal terms, no UI text that the user wouldn't know yet.
- `keywords`: 3–8 single words or short phrases, lowercase.
