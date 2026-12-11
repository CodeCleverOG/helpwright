<div align="center">

<h1>
  <img src=".github/assets/lockup-light.svg#gh-light-mode-only" alt="Helpwright" width="349" height="79">
  <img src=".github/assets/lockup-dark.svg#gh-dark-mode-only" alt="Helpwright" width="349" height="79">
</h1>

### A technical writer that lives in your code.

It turns your app's code into a complete user manual, writes the FAQs from it,<br>
and keeps both up to date when the code changes.<br>
**Built for support teams and the AI agents that answer your customers.**

<br>

[![Version](https://img.shields.io/badge/version-0.1.0-A6461A.svg)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![No API key](https://img.shields.io/badge/API%20key-not%20needed-brightgreen.svg)](#trust-and-privacy)
[![No server](https://img.shields.io/badge/no%20server%20·%20no%20telemetry-brightgreen.svg)](#trust-and-privacy)
[![Platforms](https://img.shields.io/badge/macOS%20·%20Linux%20·%20Windows-blue.svg)](#requirements)

[![Flutter](https://img.shields.io/badge/Flutter-supported-02569B.svg?logo=flutter)](#one-engine-every-stack)
[![More stacks](https://img.shields.io/badge/React%20Native%20·%20Kotlin%20·%20Swift%20·%20React%20·%20Next.js-coming-lightgrey.svg)](#whats-next)
[![Agents](https://img.shields.io/badge/Claude%20Code%20·%20Cursor%20·%20Codex-supported-A6461A.svg)](#works-with-your-agent)

</div>

<br>

Every app needs a help center. Written by hand, it takes weeks and is out of date by the next release. Asked alone, your agent writes from whatever it reads, and nothing checks it.

**Helpwright starts from the code.** It maps everything users can see and do in your app into an **app graph**, the same way every time and with no AI. Your AI agent, following the **Helpwright skill**, turns that graph into a **knowledge base**: a complete user manual, with every fact cited and checked. From it, you get:

- **The whole manual for your support platform's AI** (Intercom Fin, Freshdesk, Gorgias, HubSpot or any AI tool), as Word and Markdown files, so it answers customers from what your app really does.
- **The FAQs your users ask**, which you approve, for a **Help screen inside your app** (`faq.json`) and for your support platform.

When the code changes, Helpwright finds the pages and FAQs the change touched, and only those are rewritten.

<p align="center">
  <img src=".github/assets/what-helpwright-makes-light.svg#gh-light-mode-only" width="900" alt="Helpwright scans your code into a deterministic app graph, with no AI; your agent writes the knowledge base, your app's user manual, every fact cited and checked; from it come the manual and the FAQs as files for your support platform, and faq.json for a Help screen in your app; after a code change, only what it touched is rewritten">
  <img src=".github/assets/what-helpwright-makes-dark.svg#gh-dark-mode-only" width="900" alt="Helpwright scans your code into a deterministic app graph, with no AI; your agent writes the knowledge base, your app's user manual, every fact cited and checked; from it come the manual and the FAQs as files for your support platform, and faq.json for a Help screen in your app; after a code change, only what it touched is rewritten">
</p>

```
/helpwright
```

That's the whole interface. Type it in your agent, and Helpwright does what your app needs next.

> **Tested on 19 real Flutter apps.** 98% of the facts we checked by hand were right, and every user-visible change was caught in update tests. [See the results →](#test-results)
>
> **See real output.** The full knowledge base, FAQs and exports Helpwright made for two open-source apps, Compass and LocalSend, are in [examples/](examples/).

<br>

**Contents** · [Get Started](#get-started) · [Why Helpwright](#why-helpwright) · [How it works](#how-it-works) · [The knowledge base](#the-knowledge-base) · [FAQs](#faqs-from-the-knowledge-base) · [Where each file goes](#where-each-file-goes) · [Test results](#test-results) · [Trust and privacy](#trust-and-privacy) · [Your agent](#works-with-your-agent) · [Stacks](#one-engine-every-stack) · [What's next](#whats-next) · [Detailed guide](#detailed-guide) · [Troubleshooting](#troubleshooting) · [Questions](#questions) · [Build from source](#build-from-source) · [License](#license)

<br>

## Get Started

### 1. Install Helpwright

**No Node.js, no API key, no account.** One command gets the right build for your system and adds the skill for Claude Code:

```bash
curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh | sh -s -- --skill claude --global
```

<sub>For Cursor or Codex, use `--skill cursor` or `--skill codex`. Windows, other options and installing without the skill: [Detailed guide](#1-install-helpwright-1). **Restart your agent's app afterwards** so it finds `helpwright`.</sub>

### 2. Type `/helpwright` in your app

Open your Flutter app in Claude Code, Cursor or Codex and type:

```
/helpwright
```

<sub>The agent scans the app, writes the knowledge base and the FAQs, and checks them. It takes 10 to 30 minutes. In Codex, type `$helpwright`.</sub>

### 3. Export

```
/helpwright export
```

You get the knowledge base and the FAQs as files for your support platform, and the FAQs as `faq.json` for a Help screen in your app ([where each file goes](#where-each-file-goes)). FAQs ship only once you approve them, so the agent asks you first: read them and reply "approved".

### 4. Commit `.helpwright/`

Commit the `.helpwright/` folder in your app. Helpwright compares later code changes with this commit.

### 5. Stay up to date

After a code change, type `/helpwright` again. Helpwright finds what changed, and only those pages and FAQs are rewritten. **Your docs never drift from your code.**

<br>

## Why Helpwright

|  | By hand | Your agent alone | **Your agent + Helpwright** |
|---|---|---|---|
| **Starts from** | Memory | The files it opens | A **deterministic** app graph: same code, same graph |
| **Coverage** | What someone remembers | What it happened to read | Every screen, task, setting, error and permission, or a reason why not |
| **Unknowns** | Found by users | Not listed | Gaps, with file and line |
| **Accuracy** | Until the next release | Unchecked | Every citation checked |
| **After a change** | Reread everything | Start over | Only what the change touched is rewritten |
| **Review** | The writer | You read it all | Every page and FAQ cites its source, so you can check it; you approve each FAQ |
| **Cost** | Weeks of writing | Your agent's usage | Your agent's usage; no server, API key or account |
| **What you get** | Articles to keep up by hand | Text to check line by line | A cited user manual, and FAQs from it, ready for your support platform and your app |

<br>

## How it works

**Compiler-grade analysis, not guesswork.** Helpwright reads your app with the language's own compiler tools (for Flutter, Dart's analyzer), so every name means exactly what it means to the compiler. From that it builds a map of your app, an **app graph**: every screen, button, text and path users meet, the conditions on each, and a list of what it couldn't work out, with file and line. Same code, same graph, byte for byte. Your agent writes the manual from that graph, and every fact it writes is checked against it.

```
        Your code
            │
            ▼
 ┌─────────────────────┐
 │   helpwright scan   │   a deterministic app graph: screens, actions and texts, plus gaps
 └──────────┬──────────┘   (compiler tools, no AI: same code, same graph)
            ▼
 ┌─────────────────────┐
 │     Your agent      │ ◀──── helpwright diff ◀──── code change
 │ + Helpwright skill  │       (only what it touched is rewritten)
 └──────────┬──────────┘
            ▼
 ╔═════════════════════╗
 ║   KNOWLEDGE BASE    ║   your app's user manual, every fact cited and
 ║   .helpwright/kb/   ║   checked by helpwright validate
 ╚══════════╤══════════╝
            │
            ├──────────────────────────────┐
            ▼                              ▼
 ┌─────────────────────┐        ┌─────────────────────┐
 │     The manual      │        │        FAQs         │
 │      as files       │        │     you approve     │
 └──────────┬──────────┘        └──────────┬──────────┘
            │                              │
            ▼                              ├──▶ faq.docx, faq.md
   kb.docx, kb.md                          │    your support platform, beside the manual
   your support platform's AI              │
   (Intercom Fin, Freshdesk, …)            └──▶ faq.json
                                                a Help screen in your app, offline

   Coming from the same knowledge base: help center, in-app chatbot
```

| Step | What happens |
|---|---|
| **1. Scan** | `helpwright scan` maps every screen, button, text and path, without running the app and without AI. Same code, same app graph. What it can't work out is listed as a **gap**, with file and line. |
| **2. Write** | Your agent writes the knowledge base from the app graph, with every fact cited. It opens the code only where the graph falls short. |
| **3. Check** | `helpwright validate` checks every citation, every link, and that nothing users can see is missing. |
| **4. FAQs** | The agent writes the FAQs from the knowledge base. |
| **5. Approve and export** | You approve the FAQs, and `helpwright export` writes the files ([details](#4-approve-and-export)). |
| **6. Update** | After a code change, `helpwright diff` finds what really changed and which pages and FAQs it touches. Only those are rewritten. |

<br>

## The knowledge base

The knowledge base is what Helpwright makes: your app's **user manual**, written from the code. It's plain Markdown in `.helpwright/kb/`, in your repository: one file per screen, task, concept, setting or permission, each in the same fixed layout. Every other output comes from it.

**Who it's for**

- **Your support platform's AI.** It answers customers from the whole manual, not from the few articles someone found time to write.
- **Your support team.** What a screen, a setting or an error really does, for the version a customer has.
- **Product, QA and new team members.** A full map of what users can see and do.
- **Teams without a technical writer.** A complete manual in an afternoon, not weeks.
- **Agencies.** A handover manual for every app you ship.
- **Your agent.** It writes the FAQs from it, and the in-app chatbot will answer from it next.

**What's in it**

| Section | What it holds |
|---|---|
| **Overview** | What the app is for and its main areas |
| **Navigation** | Where the app opens, its tabs and menus |
| **Screens** | Every page and tab, with its dialogs and sheets |
| **Tasks** | Steps, the result, and what to do when it fails |
| **Concepts** | What the app's own words mean |
| **Settings** | Every preference and what it changes |
| **Permissions** | Why the app asks, and what happens if you say no |
| **Troubleshooting** | Problems not tied to one task |
| **Limitations** | What users can't do, and what is unknown |

**What a section looks like.** This is a task (shortened):

```markdown
---
id: kb.task.add_a_habit
type: task
title: Add a habit
summary: On the Habits tab, tap the plus (+) button, type a name and tap Save.
area: Habits
questions:
  - How do I add a habit?
  - Why is Save greyed out?
---

## Steps

1. On the **Habits** tab, tap the plus (+) button [ref:action.habits.add].
2. Type a **Name** [ref:field.new_habit.name] and tap **Save** [ref:action.new_habit.save].

## Result

The habit appears on the **Habits** tab [ref:screen.habits].

## If it doesn't work

- **Save** stays greyed out until the habit has a name [code:lib/habits/new_habit.dart:58].
- You see "A habit with this name already exists." [ref:message.new_habit.duplicate_name]
  Pick another name.
```

- `[ref:…]` is a fact from the scan. `[code:…]` is the exact line the agent read.
- Helpwright checks both: the words must be the app's real words, and the line must exist.
- `questions` lists what users type into a help search, so a support AI finds the section by their words.

Whole knowledge bases, as written and approved, are in [examples/](examples/): [Compass](examples/compass_app/) (15 sections) and [LocalSend](examples/localsend/) (42 sections).

**One knowledge base, many outputs.** The manual for your support platform and FAQs today; help articles, a help center and an in-app chatbot next. They all come from the same source, so they never contradict each other.

<br>

## FAQs from the knowledge base

The agent writes the questions your users really ask, in their words:

- **Every main task:** "How do I add a habit?"
- **Every way to get stuck:** "Why is Save greyed out?"
- **Every permission:** "Why does the app want my location?"
- **What users wonder:** "Does it work offline?" "Is my data kept if I sign out?"

Each FAQ comes from one section of the knowledge base. If the manual is missing a fact, the agent adds it to the manual first, so the manual keeps getting more complete. You read and approve every FAQ before it ships.

### Show the FAQs in your app

`faq.json` is for your users, inside your app: a Help screen they open from a menu or the settings, with the same answers your support platform has. The app bundles the file, so it works offline, with no server.

<p align="center">
  <img src=".github/assets/faq-in-app-light.svg#gh-light-mode-only" width="760" alt="An example Help screen: a search box and the FAQs grouped into how to, troubleshooting and good to know; one answer open, with related questions below">
  <img src=".github/assets/faq-in-app-dark.svg#gh-dark-mode-only" width="760" alt="An example Help screen: a search box and the FAQs grouped into how to, troubleshooting and good to know; one answer open, with related questions below">
  <br>
  <sub>An example of a Help screen built from <code>faq.json</code>.</sub>
</p>

The file looks like this:

```json
{
  "schema_version": 1,
  "app": "habits",
  "app_version": "2.4.0",
  "docs_revision": 3,
  "locale": "en",
  "generated_from": "9fceb02d0ae598e95dc970b74767f19372d61af8",
  "faqs": [
    {
      "id": "faq.add_a_habit",
      "kind": "how_to",
      "question": "How do I add a habit?",
      "questions": ["How do I add a habit?", "How do I start tracking something new?"],
      "answer_markdown": "1. On the **Habits** tab, tap the plus (+) button.\n2. Type a **Name** and tap **Save**.\n\nThe habit appears on the **Habits** tab.",
      "related": ["faq.set_a_reminder"]
    }
  ]
}
```

| Field | Use it for |
|---|---|
| `question`, `answer_markdown` | What you show. Answers are Markdown: numbered steps and **bold** button names, citations removed. A link to another FAQ points to its id: `[sign in](faq.sign_in)` |
| `kind` | Grouping the list: `how_to` (How to), `problem` (Troubleshooting), `meaning` (Good to know) |
| `questions` | Every way users ask it, for a search box |
| `related` | A "See also" list |
| `app_version`, `docs_revision` | The docs version (`2.4.0 r3`), so the answers match the build they ship in |

The full format is in [`schemas/v1/faq-export.json`](schemas/v1/faq-export.json). Today you add the Help screen yourself; a ready-made Flutter package with FAQ and chat screens is [coming](#whats-next).

<br>

## Where each file goes

`/helpwright export` writes everything from the knowledge base in one go:

| File | Where it goes | Who reads it |
|---|---|---|
| `.helpwright/export/support/kb.docx`, `kb.md` | Your support platform's AI, or any AI tool | Your customers, through that AI, and your support team |
| `.helpwright/export/support/faq.docx`, `faq.md` | The same platform, beside the manual | The same |
| `.helpwright/export/faq.json` | Your app's assets, shown on a Help screen ([how](#show-the-faqs-in-your-app)) | Your users, inside your app, offline |

The `.docx` files are for platforms that take uploads: Word is the one format all of them take. The `.md` files are for AI tools that read Markdown, file syncs and your own chatbot. `faq.json` holds the same answers as `faq.docx` and `faq.md`, word for word, in a form your app's code reads.

**What's in the support files.** The knowledge base files start with your app's name, its version and a contents list by area. Each section has its title, a one-line summary, the text and the questions it answers, so the AI finds it by the words users type. Citations and notes about what isn't known are left out. The FAQ files hold every approved FAQ, grouped into how-tos, troubleshooting and good-to-know; each FAQ has its question, its answer and the other ways users ask it.

**Where to add them** (from each platform's help pages, December 2026):

| Platform | Where |
|---|---|
| **Intercom Fin** | Fin's content: upload `kb.docx` and `faq.docx` (PDF or DOCX, up to 100 documents per workspace) |
| **Freshdesk Freddy** | The AI agent's knowledge sources: upload `kb.docx` and `faq.docx` (PDF, DOCX or TXT, up to 35 MB) |
| **Gorgias AI Agent** | Knowledge, External documents: upload `kb.docx` and `faq.docx` (up to 10 files) |
| **HubSpot customer agent** | The agent's knowledge sources: upload the `.docx` or the `.md` files |
| **Zendesk AI agents** | No file upload: add the FAQs and the sections you need as help center articles, copying them from `faq.md` and `kb.md` |
| **Help Scout AI Answers** | No file upload: add them as Docs articles, copying them from `faq.md` and `kb.md` |
| **Any other AI tool** | `kb.md` and `faq.md` |

After the app changes and the agent updates the docs, export again, then replace the files you uploaded and the `faq.json` in your app.

<br>

## Test results

We tested Helpwright on **19 real Flutter apps** (15 open source), from a handful of screens to more than a hundred. **11 were new to Helpwright**: we scanned them without opening the code first. All runs used Claude Code with Claude Sonnet, and every result was graded by hand against the code.

| | What we tested | Result |
|---|---|---|
| **Accuracy** | Facts checked by hand against the code | **~210 checked, 4 wrong (98% right)** |
|  | Wrong FAQ answers, latest runs on new apps | **0** |
|  | Prepared questions answered by the knowledge base | **93–95%** |
|  | Prepared questions answered by the FAQs | **up to 91%** |
| **Updates** | Seven planted changes (renamed button, new page, removed button, new error, …) | **All seven found and rewritten** |
|  | Months of real commit history, on two apps | **Every user-visible change caught** |
| **Scan** | Same code, scanned twice | **Byte-identical**, all 19 apps |
|  | Full run (scan, knowledge base, FAQs) | 10 to 30 minutes |

<sub>Prepared questions were written from each app's code before the run. "Wrong" means the code says otherwise; a few more answers were true but too broad. Numbers from tests run in November–December 2026; re-measured for each release.</sub>

<br>

## Trust and privacy

A wrong help center is worse than none. Helpwright is built so every answer can be checked.

- **Same code, same app graph.** The scan is deterministic: no AI decides what is on a screen, and the same code gives the same app graph, byte for byte.
- **Misses are written down.** Anything Helpwright can't work out becomes a gap with file and line. Nothing is guessed.
- **Every fact has a source.** `helpwright validate` rejects a citation that doesn't exist or doesn't match.
- **Coverage is checked.** Validation fails while any screen, task, error or permission the scan found is missing. The agent reads the code for what the scan missed.
- **You approve.** A FAQ is approved only when you say so: "approved" in the chat, or a typed yes in your terminal. The agent never approves on its own.
- **Changes never ship silently.** A FAQ whose code changed is flagged. After an edit, nothing is exported until it's approved again.
- **No server, no telemetry.** Helpwright itself sends nothing anywhere and needs no API key or account. Your code goes only where your agent already sends it.
- **Everything is a file in git.** The app graph, the manual, the FAQs and the approvals show up in your pull requests.
- **Downloads you can check.** Every release archive has a GitHub build attestation, which `gh attestation verify` checks: a pass proves that Helpwright's release workflow built the file and that it hasn't changed since. It proves where the file came from, not that the code is free of bugs. How to check one is in the [Detailed guide](#detailed-guide).

<br>

## Works with your agent

Helpwright ships one skill for **Claude Code**, **Cursor** and **Codex**. Type `/helpwright` alone, or with what you want in plain words:

| Say | What happens |
|---|---|
| `/helpwright` | Does what your app needs next: the first manual and FAQs, or an update after a change |
| `/helpwright Update the docs` | Scans, finds what changed, rewrites only that |
| `/helpwright What changed?` | Shows what a code change touched, without editing anything |
| `/helpwright Check the docs` | Runs `helpwright validate` |
| `/helpwright What needs approval?` | Lists the FAQs waiting for you |
| `/helpwright export` | Asks you to approve any FAQs still waiting, then exports and says which file to upload where |

In Codex, type `$helpwright` instead of `/helpwright`.

<br>

## One engine, every stack

Helpwright is built to be **stack-agnostic**:

1. **An analyzer per language** reads code with that language's own tools.
2. **One engine** turns what it reads into the app graph. It knows no framework.
3. **Rulebooks** say what each framework's pieces mean. A new package is a rulebook, not new code.

**Supported today: Flutter.**

- **UI**: Material, Cupertino, and your own components
- **Navigation**: Navigator, go_router, auto_route, GetX; tabs, drawers, dialogs, sheets, deep links
- **State**: setState, bloc, riverpod, provider, GetX
- **Translations**: gen-l10n, easy_localization, slang, GetX
- **Platform**: iOS and Android permissions, deep links
- **Packages**: Maps (Google, flutter_map, MapLibre, Mapbox), url_launcher, share_plus, pickers, toasts and more

Packages without a rulebook are read on demand.

**Next:** mobile first, with React Native, Kotlin (Jetpack Compose) and Swift (SwiftUI), then the web, with React and Next.js.

<br>

## What's next

Helpwright starts with the knowledge base and FAQs for Flutter apps. Everything coming is built on the same knowledge base.

### ✅ Available today

| Feature | What it does |
|---|---|
| **Knowledge base** | A complete, cited user manual for your Flutter app, written by Claude Code, Cursor or Codex |
| **Support platforms** | The whole manual and the FAQs as Word or Markdown files for Intercom Fin, Freshdesk, Gorgias, HubSpot or any AI tool |
| **FAQs** | The questions users ask, approved by you, for your support platform and as `faq.json` for a Help screen in your app |
| **Updates** | Only the pages and FAQs a code change touched are rewritten |
| **Versioned docs** | Every export is stamped with your app's version |

### 🚀 Coming soon

| Feature | What it does |
|---|---|
| **In-app support chatbot** | Answers your users from your approved docs, for their exact app version and platform. It cites its sources, and hands over to a person when it doesn't know |
| **Flutter support package** | Ready-made FAQ and chat screens that follow your app's theme |
| **Help center** | Longer help articles from the same knowledge base, exported as web pages, plus `llms.txt` so AI assistants answer correctly about your app |
| **Every language** | FAQs in every language your app speaks |
| **More mobile apps** | React Native, Kotlin (Jetpack Compose) and Swift (SwiftUI) support |
| **Web apps** | React and Next.js |
| **Docs checks in pull requests** | See which pages and FAQs a change affects before it merges |
| **Support insights** | Questions the chatbot couldn't answer become missing docs; the screens users ask about most point to confusing UX |
| **Help desk sync** | Send the knowledge base to Intercom, Zendesk and Freshdesk automatically, with no upload by hand |

<br>

## Detailed guide

### Requirements

- macOS, Linux, or Windows 10 and later
- A Flutter app that builds, with its Flutter version on your `PATH` (or `FLUTTER_ROOT`, or FVM)
- git: Helpwright uses your history to find what changed
- Claude Code, Cursor or Codex

No Node.js, no API key, no account.

### 1. Install Helpwright

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh | sh
```

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.ps1 | iex
```

Then check it with `helpwright --version`. **Restart your agent's app** afterwards, so it finds `helpwright`.

**Install the skill at the same time** by adding options:

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.sh | sh -s -- --skill claude,codex --global --project ~/apps/my_app
```

```powershell
# Windows (PowerShell)
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/CodeCleverOG/helpwright/main/install.ps1))) -Skill claude,codex -Global -Project C:\apps\my_app
```

| Option | What it does |
|---|---|
| `--skill` (`-Skill`) | The agents to install the skill for: `claude`, `cursor` and/or `codex`, separated by commas |
| `--global` (`-Global`) | Installs the skill for every project |
| `--project <path>` (`-Project`) | Installs the skill into that app's folder, to commit with it. For several apps, repeat it (Windows: separate the paths with commas) |

Use `--global`, `--project`, or both. The same options work as environment variables: `HELPWRIGHT_SKILL`, `HELPWRIGHT_SKILL_GLOBAL=1`, `HELPWRIGHT_PROJECT`.

<details>
<summary><b>Where it installs, updating</b></summary>

<br>

The installer downloads `helpwright` and `helpwright_dart_helper` (Helpwright's analyzer), checks them against the release's checksums, and puts them in `~/.local/bin` (Windows: `%LOCALAPPDATA%\Programs\helpwright`, added to your `Path`). If that folder isn't on your `PATH`, it prints the line to add to `~/.zshrc` and `~/.zshenv`. Desktop apps read `PATH` only when they start; the Codex CLI reads it from the terminal you start it in.

**Update:** run the same command again. For a given version, set `HELPWRIGHT_VERSION=0.1.0`. A pre-release (a version like `0.2.0-beta.1`) installs only that way, because the installer takes the latest stable release.

</details>

<details>
<summary><b>Check a download</b></summary>

<br>

Download the archive for your platform from the [Releases page](https://github.com/CodeCleverOG/helpwright/releases), then run this with the GitHub CLI (`gh`) signed in:

```bash
gh attestation verify helpwright-macos-arm64.tar.gz --repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml
```

Another platform's archive works the same way. A pass means the file was built by Helpwright's release workflow (`.github/workflows/release.yml` in `CodeCleverOG/helpwright`), and it hasn't changed since. It doesn't mean the code has been audited or has no bugs. The installer already checks every download against the release's checksums.

The archive names carry no version, so that check passes for any release's archive. To make sure the file is the version you meant to download, add its tag:

```bash
gh attestation verify helpwright-macos-arm64.tar.gz --repo CodeCleverOG/helpwright --signer-workflow CodeCleverOG/helpwright/.github/workflows/release.yml --source-ref refs/tags/v0.1.0
```

Each archive holds `helpwright`, `helpwright_dart_helper`, `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES`. The installer copies only the two programs, so the other three stay in the archive.

</details>

### 2. Install the skill

Skip this if the installer already did it. In your app's root (the folder with `pubspec.yaml`):

```bash
helpwright skill install claude    # or cursor, codex, or several: claude codex
```

Here the agents are separated by spaces, not commas. Commit the skill so your team gets it too. Add `--global` for all your projects, or `--project <path>` (repeatable) to install into another app without `cd`. Run it again after updating Helpwright.

<details>
<summary><b>Where each agent's skill goes</b></summary>

<br>

| Agent | In the app | With `--global` |
|---|---|---|
| Claude Code | `.claude/skills/helpwright/` | `~/.claude/skills/helpwright/` |
| Cursor | `.cursor/skills/helpwright/` and `.cursor/rules/helpwright.mdc` | `~/.cursor/skills/helpwright/` |
| Codex | `.agents/skills/helpwright/` | `~/.agents/skills/helpwright/` |

</details>

### 3. Write the knowledge base and the FAQs

Open your app in your agent and type:

```
/helpwright
```

Or say exactly what you want: `/helpwright Write the user manual, then the FAQs.`

The agent prepares and scans the app, writes the knowledge base to `.helpwright/kb/` and the FAQs to `.helpwright/content/faq/`, and checks them. A run takes 10 to 30 minutes. When it's done, read `.helpwright/kb/_report.md`: what it covered, what it read, and its notes for you.

<details>
<summary><b>Tips for Cursor and Codex, and when the scan stops</b></summary>

<br>

- **Codex:** type `$helpwright`, or pick `helpwright` from `/skills` (restart Codex if it isn't listed). Codex asks before `helpwright prepare`, which fetches packages; allow it.
- **Approve the `helpwright` commands** the agent runs.
- **If the scan stops** (the app doesn't build, or analyzer errors), the agent shows you the fix. Run it and ask again.
- **Tokens:** a mid-sized app uses about 6 to 30 million input tokens, almost all cached.

</details>

### 4. Approve and export

Type:

```
/helpwright export
```

FAQs ship only once you approve them, so the agent first lists the FAQs waiting. Read them, then reply **"approved"** (or "approve faq.log_out" for one), and the agent approves them and exports. You can also approve them yourself in a terminal, then tell the agent "done":

```bash
helpwright approve              # lists the FAQs waiting, with what to check in each
helpwright approve --all        # or one at a time: helpwright approve faq.log_out
```

Type `yes` to confirm. Approving doesn't export anything by itself.

The export writes the files described in [Where each file goes](#where-each-file-goes). To write them elsewhere, run `helpwright export` with `--support-out <folder>` or `--app-out <file>` (such as `assets/helpwright/faq.json`). `faq.json` is in your app's default language.

When the export writes nothing:

- **Before you have FAQs,** it writes the manual alone.
- **Once there are FAQs,** it writes nothing while one waits for approval (a new one, or one changed since you approved it), so the manual and the FAQs always ship together.
- **While `helpwright validate` finds errors** in the manual, it stops. Ask your agent to fix them first.

Then commit `.helpwright/`: Helpwright compares later changes with this commit.

<details>
<summary><b>The docs version</b></summary>

<br>

Each approval records the docs version: your app's version from `pubspec.yaml` plus a revision, such as `2.4.0 r1`. The revision goes up with each approved change and restarts at r1 with a new app version.

When you bump `version` in `pubspec.yaml`, run `helpwright scan`. If no FAQ changed, `helpwright export` asks you to stamp the docs with the new version: run `helpwright approve --all` and type `yes`. A new build number alone (`2.4.0+12` → `2.4.0+13`) needs nothing.

</details>

### 5. After a code change

Commit the change, then type `/helpwright` again (or `/helpwright Update the docs`). The agent rewrites only what the change touched. Then type `/helpwright export` to approve the changed FAQs and export.

<details>
<summary><b>What's in <code>.helpwright/</code></b></summary>

<br>

| Path | What | In git |
|---|---|---|
| `helpwright.yaml` | Settings (optional to edit) | yes |
| `artifacts/` | The scan's app graph and gaps. Never edit: every scan rewrites it | yes |
| `kb/` | The knowledge base, and `_report.md` | yes |
| `content/faq/` | The FAQs | yes |
| `content.lock` | Approvals, and what each FAQ rests on | yes |
| `export/faq.json` | The FAQs for your app's Help screen | your choice |
| `export/support/` | The manual and the FAQs for your support platform (`kb.docx`, `kb.md`, `faq.docx`, `faq.md`) | your choice |
| `cache/` | Speeds up the next scan | no |

To remove Helpwright from an app, delete `.helpwright/` and the skill folder.

</details>

### Uninstall

```bash
helpwright uninstall              # add --skills to remove the skills installed with --global too
```

It shows what it will remove and asks you to type `yes`. Your apps' `.helpwright/` folders and the skills inside your apps stay. If `helpwright` itself no longer runs, the install script can remove it: add `--uninstall` to the install command (Windows: set `$env:HELPWRIGHT_UNINSTALL = '1'` first).

<br>

## Troubleshooting

<details>
<summary><b>The scan stops (exit code 4)</b></summary>

<br>

Helpwright checks that your app builds before it reads it: dependencies installed, generated code up to date, no analyzer errors. When something is off, it stops and prints the exact command that fixes it. Run that command, or `helpwright prepare` to run the usual ones (`flutter pub get`, code generation), then scan again. Helpwright never installs anything without being asked.

</details>

<details>
<summary><b>The agent says it can't find <code>helpwright</code></b></summary>

<br>

Check `helpwright --version` in a terminal. If it works there, restart the agent app: desktop apps read `PATH` only when they start. If it doesn't, the folder the installer used (`~/.local/bin`, Windows: `%LOCALAPPDATA%\Programs\helpwright`) isn't on your `PATH`: add the line the installer printed to `~/.zshrc` and `~/.zshenv`, then open a new terminal.

</details>

<details>
<summary><b><code>helpwright validate</code> fails (exit code 3)</b></summary>

<br>

Each error names the file, the line and how to fix it: a citation that doesn't match the code, a broken link, or something users can see that no section covers. Ask your agent to fix the errors, then validate again.

</details>

<details>
<summary><b><code>helpwright export</code> refuses</b></summary>

<br>

It names the reason:

| Reason | What to do |
|---|---|
| `approval_pending` | A FAQ is new, edited, or its code changed. Run `helpwright approve` to see which, read them, and approve them. |
| `docs_version` | The app's version changed since the FAQs were approved. If nothing else changed, run `helpwright approve --all` and type `yes` to stamp them with the new version. |
| `scan_outdated` | The app's version is newer than the last scan. Run `helpwright scan`. |
| Validation errors | Fix them first (see above). |

</details>

<br>

## Questions

<details>
<summary><b>Does Helpwright send my code anywhere?</b></summary>

<br>

Helpwright itself doesn't: it runs on your machine, with no server and no telemetry. The writing is done by your own agent, which sends code to its model provider as it does for any other task.

</details>

<details>
<summary><b>Do I need an API key or an account?</b></summary>

<br>

No. Helpwright uses the agent you already have.

</details>

<details>
<summary><b>What if Helpwright misses something?</b></summary>

<br>

Helpwright lists what it couldn't work out, and the agent reads the code for anything that matters to users. The run report lists what it read and its open questions, and you read every FAQ before approving it.

</details>

<details>
<summary><b>Can I edit the knowledge base and the FAQs?</b></summary>

<br>

Yes. They're Markdown files. `helpwright validate` checks your edits too, and an edited FAQ waits for approval again.

</details>

<details>
<summary><b>Will an update rewrite my whole manual?</b></summary>

<br>

No. Only the pages and FAQs the change touched. Everything else stays word for word, and stays approved.

</details>

<details>
<summary><b>Which languages are the FAQs in?</b></summary>

<br>

Your app's default language today. Every language your app supports is coming: see [What's next](#whats-next).

</details>

<details>
<summary><b>My app isn't Flutter. Can I use Helpwright?</b></summary>

<br>

Not yet. React Native, Kotlin and Swift are next, then React and Next.js on the web.

</details>

<details>
<summary><b>Who owns the docs Helpwright writes?</b></summary>

<br>

You do. The knowledge base, the FAQs and the exported files are yours, under whatever terms you choose. Helpwright's license covers only Helpwright's own code.

</details>

<br>

## Build from source

You need Node 26, pnpm 10 or later (install it any way you like; in this repository it switches itself to the version pinned in `package.json`) and Flutter:

```bash
git clone https://github.com/CodeCleverOG/helpwright.git && cd helpwright
pnpm install
pnpm build
```

This writes `dist/helpwright` and `dist/helpwright_dart_helper`. Keep them together on your `PATH`. How Helpwright works inside: [ARCHITECTURE.md](ARCHITECTURE.md). To contribute or cut a release, see [CONTRIBUTING.md](CONTRIBUTING.md).

<br>

## License

Helpwright is licensed under the [Apache License 2.0](LICENSE). Copyright 2026 CodeClever.

The license doesn't cover the Helpwright name or logo. The docs Helpwright writes for your app are yours.

Each release archive contains `LICENSE`, `NOTICE` and `THIRD-PARTY-NOTICES`. The last lists the third-party code built into the two programs, each with its license: in `helpwright`, the npm packages and the Node.js runtime; in `helpwright_dart_helper`, the Dart packages and the Dart runtime. The install scripts copy only the two programs, so the notices stay in the archive on the Releases page.
