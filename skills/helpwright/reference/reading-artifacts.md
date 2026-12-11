# Reading the artifacts

`helpwright scan` writes a map of the app to `.helpwright/artifacts/`: the screens, what users can tap and type on each, where each tap leads, the texts, and the **gaps**, which list what Helpwright missed or didn't understand, with `file:line`. Everything in it comes from the code, deterministically. Nothing in it is a guess. If an app has several apps inside, each has its own subfolder with the same layout.

## "Screen" means any place that holds UI

In the artifacts, a **screen** is any place users see things and tap them, and its `type` says which:

| `type` | What users see | In the manual |
|---|---|---|
| `page` | A full screen | A screen |
| `tab` | One tab of a tab bar | A screen |
| `drawer` | A side menu sliding over a page | Part of navigation, not a screen |
| `dialog` | A box over a page | A step on the screen that opens it |
| `sheet` | A panel over a page, usually from the bottom | A step on the screen that opens it |

Only pages and tabs are screens to users. Drawers, dialogs and sheets open **over** a page: the `navigates_to` edge that opens one has `mode` `drawer`, `dialog` or `sheet`, and its `from` action tells you on which page. One dialog or sheet can open from several pages. `overview.json` counts screens by type in `counts.screens`.

A dialog can also be a **message** (`kind: message`, `type: dialog` or `confirmation`): the app shows it from plain texts (a title and a line), with no widgets of its own. A dialog screen is one the app builds from its own widgets, so it has its own actions and fields.

## How to read them

Read in three steps. Small files are read whole; screens are read one at a time with `helpwright show --brief`; the other large files are searched for the ids you need (grep), never read whole.

### 1. The map: read whole, first

- **`overview.json`**: the app, its entry screens, its navigation sections (tabs, drawer items), the flows, the counts, `inventory` (how much of the UI Helpwright explained), the number of gaps of each kind, and every screen with:
  - `type` (`page`, `dialog`, `sheet`, `tab`, `drawer`) and `title` (the text in the default locale);
  - `routes`, and `source` (`file:line` of the screen in the code);
  - `opens`: the screens its taps lead to;
  - `contains`: how many actions, fields, messages and settings it has;
  - `orphan: true`: no entry reaches it and nothing Helpwright understood opens it. The screens it opens are not orphans: their paths start at it (`overview.json` `roots` lists the orphans). A page with paths only from an orphan is reached from that orphan; how users get to the orphan is the one link Helpwright missed.
- **`derived/gaps.json`**: what Helpwright missed, with `file:line`. Don't read it whole. `overview.json` already has the count of each kind. Search this file for the kinds in the first table under "Which gaps to open". `unexplained_string` and `unreached_declaration` are most of a large file, and they are not a reading list.

### 2. The lists to cover: read whole, before writing

Each holds things the manual must cover, so read them all (on a large app, the part for the area you're writing):

- **`nav.json`**: the tabs, drawer items and route groups: the app's main parts and how users move between them.
- **`derived/flows.json`**: the forms users fill in, as screen → fields in order → submit: candidates for task sections.
- **`derived/errors.json`**: every error message and validation, with its screens, triggers and conditions: each belongs in the task where it happens.
- **`platform.json`**: the permissions the app asks for (with the text users see) and its deep links.

### 3. Each screen: while you write about it

Read one screen at a time, while you write that screen's sections, with **`helpwright show --brief <screen>`** (`helpwright show --brief search_form`, or the id `screen.search_form`). Pass a page together with the dialogs and sheets it opens to read them in one step (`helpwright show --brief home delete_trip`). Don't read every screen up front: the overview already gives you the whole app.

The view gathers what you would otherwise look up in five files: the screen, everything on it, what each action does, the texts, the conditions, the paths from an entry, where it is opened from, and the gaps in its files. It leaves out only bookkeeping (hashes and the rules that found each fact). Every id you may cite is in it. How to read it:

- The first lines are the screen: id · type · title, then its file and line, routes, `entry`, or `orphan`; then what the screen itself leads to (`→ replace, via redirect … screen.login when c1`), `reached via` its tab, its `texts`, `paths from an entry` (or `paths from an orphan`, each starting `orphan screen.…`, when no entry reaches it) and `opened from`.
- `elements` lists each action, field, message and setting: id · element · text, then `slot`, and its line (`:493` is a line in the screen's file; another file is named in full). `inferred` or `traced` says how Helpwright found it (see `source` below). Under it: `label` lines (its label variants), `missing label` / `missing effect` with the reason, its `effects` (`close`, `change X`, …), `→ push screen.x` (a navigation, with its `mode` and `via`), `→ shows message.x` (a message it shows), `needs permission.x`, `shown when` (its `gated_by`), `validated by`, and `reaches`.
- A text is written `"Cancel" [string.lit.cancel]`: the words in the default locale, then the id. `no text` means the element shows no fixed text. `(es only)` means the default locale lacks it.
- `when c1 & c2` means under both conditions. The `conditions` list at the end says what each one is: a known kind (`platform`, `auth`, `state`…), or `code in <file>:` with the line and the expression Helpwright saw but didn't understand (read it there if it matters).
- **Put each condition you write into plain words from the user's side**, and check it before you write it: what the user does that makes it true, and how it starts. `shown when !_hideCustomServer` is "shown once you tap **Use custom server**" only if `_hideCustomServer` starts as `true`: read the field's declaration (one line) whenever the meaning depends on how it starts or on a `!`. Never write a condition you haven't turned into the user's words this way.
- **A platform condition hides things.** When an element is `shown when` a platform (desktop, web, iOS, Android) or its opposite, say in that section where it isn't available ("Adding photos isn't available on desktop"). This holds for the app's own names too (`isDesktop`, `isTablet`, `kIsWeb`, `Platform.isIOS`): write the platform the name says, never a reason you guessed for it ("when the app can select photos").
- **Delete and other things users can't take back.** When a delete, reset or discard action shows no dialog before it acts (no `→` to a dialog, no confirmation in its effects), it happens at once: write that ("**Delete** removes the routine at once, without asking"). When the same thing can be deleted from two places and only one asks first, say so in both.
- The last line, `cut short: …`, appears only when a list was too long for the view, and names the file with the rest. Open `screens/<name>.json`, `edges.jsonl` or `derived/paths.json` only for that part, and only when you need it.

You don't need `manifest.json` (scan facts), `strings.json` (l10n keys and parameters, no texts) or other locales' text files, unless you're asked to.

### All files

| File | Holds | Find by |
|---|---|---|
| `screens/<name>.json` | A screen and everything on it, with hashes and sources (`helpwright show --brief` reads it for you) | the screen's name |
| `edges.jsonl` | One relation per line: `contains`, `navigates_to` (with `mode`), `triggers` (shows a message), `gated_by` (shown only under a condition), `validates`, `reached_via` (under a tab), `requires` (a permission), `opens` (a deep link) | `"from":"<id>"` for what an action does, `"to":"<id>"` for what leads to a screen |
| `strings/<default locale>.json` | Every text: string id → text | the string id (`string.lit.search`, `string.signIn`) |
| `strings.json` | Each text's l10n key, `{params}` and where it's written (no texts) | the string id |
| `conditions.json` | When something is shown or happens: auth, platform, plan, flag, permission, app state, or `opaque` (Helpwright saw a check but not its meaning; read the code at its source) | the condition id |
| `nav.json` | Tabs, drawer items, route groups | the section id |
| `platform.json` | Permissions (with the text users see) and deep links | the id |
| `derived/paths.json` | How to get to each screen from the entry points | the screen id |
| `derived/flows.json` | Form flows: screen → fields in order → submit | the flow id |
| `derived/errors.json` | Every error message and validation, with its screens, its triggers and its conditions | the message id |
| `derived/gaps.json` | What Helpwright missed, with `file:line` | the `kind`, or a `file` |
| `manifest.json` | Scan facts: tool and toolchain versions, locales, coverage counts | — |

## What the fields mean

The names below are the fields of the screen files. The view writes the same facts in short: `missing label: not_found` is `unresolved` with `part: "label"`, `shown when` is `gated_by`, `no text` is `label: null`.

- **Texts are ids.** `label`, `title`, `hint`, `text` and `message` hold a string id, so look the text up in `strings/<default locale>.json`. `null` means the element shows no fixed text.
- **A missing label always says why.** An action with `label: null` has `unresolved` with `part: "label"` and a `reason`:
  - `runtime_value`: Helpwright saw a value it can't know before the app runs. Often that's data (a user name, a list item), but it can also be the app's own translation helper or getter that Helpwright doesn't follow yet. Read the code before you call it data;
  - `not_found`: Helpwright found no text it could read (an untranslated key, an image, a widget it doesn't know). **Read the code at the action's `source`** to find out what the user sees;
  - `native_code`: the text goes to native code; `candidates` lists the texts the app passes in.

  An action that shows only an icon has `label: null`, its `icon`, and no `unresolved`.
- **A missing effect.** `unresolved` with `part: "effect"` means Helpwright proved the tap does something but couldn't tell what. `symbol` names where it lost the trail, and the `unresolved_effect` gap gives that place's `file:line`:
  - `runtime_value`: the tap calls a function it was handed (`onTap: widget.onTap`, `onSelected(choice)`). What it does is decided where the screen or component is used: find that place and what it passes in;
  - `not_found`: the tap runs code Helpwright has no rule for (`symbol` is the call). Read it;
  - `native_code`: the effect happens in platform code;
  - `budget`: Helpwright stopped following the calls.

  Read the code at that place (`file:line`, when given). A missing effect can sit next to effects Helpwright did find: the tap does those **and** something more. **An action with no effect edge, no `effects` and no `unresolved` effect really does nothing** Helpwright can see in the code (an empty handler); every tap Helpwright loses track of says so.
- **`effects`** on an action: what a tap does besides opening a screen or showing a message. `close` closes the screen, dialog or sheet it is on; `open_url` opens a link outside the app (`target` is the link when Helpwright knows it); `share`, `pick_file` and `copy` open the share sheet, a file or photo picker, the clipboard; `change` writes a value the app keeps (`target` is the code's field name, which users never see: it tells you what the screen may show differently afterwards, and which code to read if you need to know). Each may have `when`, like edges.
- **`reaches`** on an action: the app functions the handler calls, each with its `symbol` and `file:line`. Helpwright does not say what they do. Read one when the manual needs a rule users can see (a limit, a lock, who is allowed, what a count becomes, a message the artifacts don't already have). Skip a function that only calls the framework or only does something the artifacts already state. A tap that only calls the framework has no `reaches`. Widget construction and `build` are left out.
- **`gesture`**: how the user does it when it isn't a tap: `long_press`, `double_tap`, `drag`, `swipe` (a row swiped away), `pull_to_refresh`. Swipe and pull actions have element `area` and often no label: say where on the screen they are.
- **`range`** on a `slider` action: the lowest and highest number it picks, how many steps, and where it starts, each only when the code fixes it. A slider usually has no label of its own: name it from the screen text next to it (read the code if unsure). It does nothing while its `change` effect's `when` is false.
- **`label_variants`**: the button's text changes with the state (`Send`, then `Sending…`); each version with its conditions. `label` is the first one.
- **`texts`** on a screen: its other fixed texts in screen order (headings, captions, chips, empty states), each with `when` when it shows only under conditions (`No gifts yet` when the list is empty). Labels, the title, hints and messages aren't repeated there. Values from the app's data (a name, an amount) are never texts: read the code for what they show.
- A screen can **move on by itself** (a splash screen): a `navigates_to` edge whose `from` is the screen, not an action.
- **`via`** on a `navigates_to` edge (and on a path hop) says what starts it when it isn't a tap or the screen opening:
  - `listener`: the tap changes something the app watches, and the app moves on when it does (tap **Place order** → the receipt opens once the order is placed; tap the chart icon → Statistics opens because the app shows the pages its state asks for). Write it as the tap's result, with its `when`.
  - `back`: pressing back (or swiping back) on that screen opens the target instead of just closing (a "Leave without saving?" dialog).
  - `redirect`: the app sends the user to the target instead of the screen they were going to, under the `when` conditions (signed out → Sign in). An edge from an entry screen means it applies when the app opens.
  - `app_event`: something outside the app opens the target: a link, a shared file, a notification. The edge starts at the entry screen; read the code at `source` to say which kind of link or event.
- Error messages of a form checked by hand (a text the screen shows once a failed check sets it) are `message` facts the submit button `triggers`, with the check as `when`. Helpwright marks one `error` only when it can prove the tap stops on that check; otherwise it's `info`, so read the message's text and `when` to tell an error from a confirmation.
- **`when` on an edge** lists the conditions under which that effect happens ("goes to Home *if* sign-in succeeds"). The same tap under other conditions is another edge.
- **`gated_by`** says when an element or screen is *shown* at all.
- **Elements inside the app's own components** (`inferred`) are sourced where the screen uses the component, so two uses are two elements. The widget itself is in the component's file: the `source` of the element's `gated_by` and effect edges often points there.
- **`source`** is `file:line` plus `confidence`:
  - `exact`: a framework rule matched;
  - `inferred`: found through the app's own components, sourced where the screen uses them;
  - `traced`: reached through state management (event → state → listener).
- **`slot`** says where on the screen an element sits (`appBar.actions`, `floatingActionButton`). Without one, it's in the body.
- An action's id has the form `action.<screen>.<anchor>`, where the anchor is the label's key or text, a widget key, the handler's name or the icon. An anchor like `button_2` means Helpwright had nothing better. It says nothing about what the user sees.

## When to open source code

Trust a fact the artifacts already state: a label, a title, a destination, a condition, a fixed text. Don't open the file to confirm it. Open a range of lines, not the whole file, and only for one of these reasons:

- a missing label or a missing effect, at the place that field describes above;
- a gap that "Which gaps to open" says to open;
- one function in `reaches`, when the manual needs the user-visible rule;
- a screen you are writing that looks thin for what it shows (few actions, a menu built from a list, a message from a callback, a router redirect);
- an action with no result a user would see, or with only its failure (an error message, but nothing for success). Sign out, Save, Delete, Send and Pay always end somewhere. Read that action's handler: often a callback passed to another function (`result.fold(onFailure, onSuccess)`, `.then(…)`, `onSuccess:`) that Helpwright didn't follow;
- what leaving a screen does (below), and for a task users do over many pages or minutes (a workout, a multi-step form): whether coming back keeps their place, and for how long;
- a screen or card that shows "your current" or "today's" item when the app picks which one: read the code that picks it and say the rule ("the plan whose dates include today");
- a condition whose meaning depends on how a field starts (above);
- a screen you found only in the code, which has no artifacts.

**Leaving a screen.** Users also leave a page or sheet by going back, dragging it down or tapping beside it, and some apps save, discard or ask at that moment. Helpwright records what back opens (`via: back`), not what is saved. So search the app's code **once** for the handlers that run then (Flutter: `onPopInvoked`, `onWillPop`), and for each one on a screen or sheet where users enter or change something, read it: `didPop` true runs once the screen has closed, false means closing was stopped. If it saves, discards or resets something users entered, write that in the task's Result ("Dragging the sheet down also saves the waypoint; its close button doesn't"). Skip a handler that only changes what is shown.

When none of these applies, trust the artifacts. Reading every source file is never the way to be complete: it costs much more and repeats what the artifacts already say.

Values from the app's data (a name, an amount) are described as data. Open the code for them only when you can't tell what the screen is showing.

## Which gaps to open

A gap says Helpwright did not turn that place into a fact. The entry itself is enough to judge it: `kind`, `detail`, `symbol`, `texts`, `file`, `line`. Open the source only when the entry would change what the manual says a user can see or do. Opening every gap is wrong: most entries are routes, keys, asset paths, and declarations the walk never entered.

Search `derived/gaps.json` for the kinds in the first table, and read those entries. Don't search `unexplained_string` or `unreached_declaration` up front: on a large app that search is most of the file. Look at those two only inside a file you have already opened for another reason. Open the source when the row says to.

| Kind | Open the source when |
|---|---|
| `unreached_ui` | `texts` or `detail` is a dialog, sheet, drawer, message, or page the manual doesn't already explain. `symbol` names the declaration. A text or field inside a screen you are already writing is read with that screen, not as its own investigation |
| `orphan_screen` | With `opened_at`: code the app runs creates the screen at those lines, and Helpwright lost the trail there. Without `opened_at`: Helpwright found no code that opens it. That is not proof: Helpwright can miss a call, and it doesn't read native code. You decide what the screen means for the manual. Read it once per orphan: the screens below it are placed from it |
| `unplaced_page` | Always. A route entry at that `file:line` creates the page `detail`, and Helpwright couldn't read the entry. Read the entry to learn its route and how users reach it, then the page's own file as you would a screen's |
| `unresolved_effect` | It sits on a screen you are writing. `detail` says where Helpwright lost the tap (`handed-in function: …`, `not recognized: …`, native code, or the budget). Start at that `file:line` |
| `unknown_route` | It sits on a screen you are writing, and the manual would name the destination |
| `opaque_ui` | It sits on a screen you are writing and the screen looks incomplete without it |
| `unresolved_string` | The missing translation is a label or message on a screen you are writing |
| `unreached_widget` | Older artifacts only. Treat it like `unreached_ui` |

Leave these unread, and say so in the report. Open one only when a screen you are writing, or an entry you already decided to open, sits in that same declaration and the lines around it are the ones that settle the fact.

| Kind | Why it stays closed |
|---|---|
| `unreached_declaration` | A method, field, getter, or class the walk never entered. Helpwright states nothing about it, and most of them are not UI. `detail` is the kind of declaration |
| `unexplained_string` | Words Helpwright could not place. `texts` already holds the string, so you can judge it without opening the file. Skip paths, URLs, route names, asset names, map keys, and single tokens. Open the line only when `texts` is a sentence, an error, a button label, or a question that belongs in a section you are writing and the artifacts don't already show it |
| `unread_declaration` | The analyzer couldn't return the code |

Skip generated files (`*.g.dart`, `*.freezed.dart`, `*.gr.dart`, `*.config.dart`, `*.mocks.dart`, gen-l10n's output). They are not screens, and Helpwright lists no gaps in them.

Helpwright can't list what it never noticed. When a screen you are writing looks thin for what it shows (few actions, a menu built from a list, a message from a callback, a router redirect such as to sign-in), read that screen's source. The screen's fixed texts are its `texts`: cite those, and don't open the file to copy them.

Three patterns that look odd:
- A tab whose screen has nothing on it (`…_route`), next to an orphan screen with a similar name: the orphan is the tab's real content.
- An `opaque` condition written `<call> runs <name>` (`Either.match runs onRight`) means the code handed functions to a call that decides which of them runs, often one for a failure and one for success (or whether the only one runs). Read the call at the condition's source to say which case it is, in the user's words ("if signing out fails"). Never write that all of them happen.
- An `opaque` condition comparing two constants (`A.x == A.y`) can never be true. Treat the edge under it as wrong and check the code.

## Answering "what can a user do on screen X?"

1. Find X in `overview.json` (by title, route or id), and run `helpwright show --brief <X>`.
2. Each action and field has its text and what it does (edges, `effects`, `reaches`), with `shown when`, `when` and `gesture`. Read a function in `reaches` when the task depends on the rule in it.
3. For anything with `missing`, read the code at the place the reading rules name. A gap listed in the view is opened only when "Which gaps to open" says so. Say what you learned from the code and where.
4. Never state a label, a destination or a condition that neither the artifacts nor the code you read shows.
