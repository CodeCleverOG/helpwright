---
id: kb.screen.language
type: screen
title: Language
summary: The Language screen lists every language LocalSend is translated into and lets you pick one.
area: Settings
questions: []
grounded_in: [string.settingsTab.title, string.settingsTab.general.title, string.settingsTab.general.language, string.settingsTab.general.languageOptions.system, screen.language]
open_questions: []
status: draft
---

## What it's for

Pick the language of the app, or follow the language of your device.

## How to get here

On the **Settings** [ref:string.settingsTab.title] tab, under **General** [ref:string.settingsTab.general.title], tap the button next to **Language** [ref:string.settingsTab.general.language].

## What's on it

- A list with **System** [ref:string.settingsTab.general.languageOptions.system] first, then each language. The active one has a green check mark [code:lib/pages/language_page.dart:35].

## Where it leads

Tapping a language applies it at once.
