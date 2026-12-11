---
id: kb.setting.appearance
type: setting
title: Theme, color, language and animations
summary: Under General on the Settings tab you choose light or dark, the colour scheme, the language and whether animations play.
area: Settings
questions:
  - How do I switch to dark mode?
  - How do I change the colour of the app?
  - How do I get a pure black theme for an OLED screen?
  - How do I change the app's language?
  - How do I turn off the animations?
grounded_in: [string.settingsTab.title, string.settingsTab.general.title, string.settingsTab.general.brightness, string.settingsTab.general.brightnessOptions.system, string.settingsTab.general.brightnessOptions.light, string.settingsTab.general.brightnessOptions.dark, string.settingsTab.general.color, string.settingsTab.general.colorOptions.system, string.settingsTab.general.colorOptions.oled, screen.custom_color, action.custom_color.general_confirm, action.custom_color.general_cancel, string.settingsTab.general.language, string.settingsTab.general.animations]
open_questions: []
status: draft
---

## What it changes

How LocalSend looks and which language it speaks.

## Where to find it

**Settings** [ref:string.settingsTab.title] tab, **General** [ref:string.settingsTab.general.title] section ([Settings tab](../screens/settings_tab.md)).

## Options

- **Theme** [ref:string.settingsTab.general.brightness]: **System** [ref:string.settingsTab.general.brightnessOptions.system] (follows your device), **Light** [ref:string.settingsTab.general.brightnessOptions.light] or **Dark** [ref:string.settingsTab.general.brightnessOptions.dark].
- **Color** [ref:string.settingsTab.general.color]: **System** [ref:string.settingsTab.general.colorOptions.system] (uses your device's colours; offered only where the device provides them), **LocalSend** (the app's own colours), **OLED** [ref:string.settingsTab.general.colorOptions.oled], **Yaru** and **Custom** [ref:screen.custom_color]. Choosing **OLED** also switches **Theme** to **Dark** and makes the background black [code:lib/pages/tabs/settings_tab_controller.dart:98]. Choosing **Custom** opens a colour picker with a colour wheel and a field for a hexadecimal colour code; **Confirm** [ref:action.custom_color.general_confirm] applies it, **Cancel** [ref:action.custom_color.general_cancel] leaves the colour as it was.
- **Language** [ref:string.settingsTab.general.language]: the button next to it shows the current language, or **System** when it follows your device; it opens [Language](../screens/language.md).
- **Animations** [ref:string.settingsTab.general.animations]: a switch. It starts on [code:lib/provider/persistence_provider.dart:576]. Turning it off stops the spinning logo and the sliding and fading effects.

All of these apply at once and are remembered.
