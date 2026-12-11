# Helpwright run report

## What was written
- KB sections: 42 in total. overview 1, navigation 1, limitations 1, screens 19, tasks 8, settings 5, concepts 1, permissions 4, troubleshooting 2.
- Screens found only in the code: Send tab (`screens/send_tab.md`), Settings tab (`screens/settings_tab.md`) and the Home Receive tab. The artifacts hold the three tabs as one home screen. The Settings tab's options and the sub-dialogs of Receive options (Quick Actions, Enter file name) were also added from code.
- FAQs: 29 (17 how_to, 6 problem, 6 meaning). The review merged the per-option questions into one FAQ per thing users want (for example all network options in one meaning FAQ). No FAQ was deleted.

## Helpwright's coverage
- `inventory.ui`: explained 388, linked 99, total 412.
- `inventory.strings`: shown 122, not UI 74, not explained 663.
- Gaps: opaque_ui 3, orphan_screen 26, unexplained_string 663, unreached_declaration 1595, unreached_ui 24, unresolved_effect 68.
- Pages and tabs in the manual: 30 of 30 by `helpwright validate`. Flows: the artifacts list none. Errors 3 of 3. Permissions 16 of 16.

## Validation
- Last `helpwright validate`: 0 errors, 34 warnings; 42 KB sections, 29 FAQs, FAQ topics 14 of 14.
- Warnings left: "UI text with no citation in this section". They are mostly short words that appear in many sections (Send, Receive, Settings, Close, Save to history, Quick Save) and that were cited at their first mention in a neighbouring section. Not fixed one by one. One warning, a `#` shown to users, was fixed.

## Left out of the manual
- `screen.debug`, `screen.discovery_debug`, `screen.http_logs`, `screen.security_debug`: developer debugging pages (they are named and cited in the Limitations section).
- `message.discovery_debug.failed_to_copy_logs_e`, `message.http_logs.failed_to_copy_logs_e`: errors of the debug pages' log copy button.

## FAQs you skipped
None. Every task, troubleshooting and permission section has a FAQ (`kb.task.send_a_message` through `kb.permission.location`).

## Gaps you opened
- Opened about 30 gaps' entries through `helpwright show --brief` for the screens above and read the source of the screens they pointed at (see the table).
- Left unread: `unreached_declaration` (1595, internal declarations), `unexplained_string` (663, mostly paths, keys and log text), `unresolved_effect` for debug pages. The 26 `orphan_screen` entries all name an opener in app code, so none is an unknown opener.

## Source you read while writing the KB
| File | Why | Changed the manual |
|---|---|---|
| lib/pages/home_page.dart | tab layout, drag and drop | yes |
| lib/pages/tabs/receive_tab.dart | Receive tab content | yes |
| lib/pages/tabs/send_tab.dart, send_tab_vm.dart | Send tab, send modes, scan popup | yes |
| lib/pages/tabs/settings_tab.dart, settings_tab_controller.dart, settings_tab_vm.dart | settings layout and conditions | yes |
| lib/util/native/file_picker.dart | pickers per platform, permissions | yes |
| lib/provider/persistence_provider.dart, settings_provider.dart | defaults, Quick Save modes | yes |
| lib/pages/receive_page.dart, receive_options_page.dart, progress_page.dart, send_page.dart | request, options, progress | yes |
| lib/provider/network/server/controller/receive_controller.dart, send_controller.dart | quick save rule, link auto accept, storage request | yes |
| lib/pages/receive_history_page.dart, web_share_page.dart, selected_files_page.dart, troubleshoot_page.dart, verify_page.dart, language_page.dart, network_interfaces_page.dart, apk_picker_page.dart, about and donation pages, changelog and what's new | page behaviour | yes |
| lib/widget/dialogs/* (pin, favorite edit, address input, quick actions, file name input, custom color, no permission, local network, text field with actions) | dialog behaviour, validation | yes |
| lib/config/init.dart, init_error.dart | what's new after update, local network permission at start, start-up error | yes |
| lib/util/native/open_file.dart, lib/model/persistence/color_mode.dart, lib/config/theme.dart | install permission, colour modes | yes |
| ios/Runner/Info.plist | permission texts | no (the artifacts had them) |

`[ref:]` citations dominate; 38 `[code:]` lines are cited.

## Source read after the KB
None. The FAQs were written from the KB sections; the missing refs found by validate were added to the sections from facts they already stated.

## Tokens (what this run read and wrote)
Not counted precisely: this run was continued after a context summary, so the counts below cover only the part I can see.
- Steps: well over 100 tool calls.
- The real numbers are in the host's usage meter.

## For the reviewer
- Learned from code: Quick Save and Quick Save for Favorites are exclusive and Quick Save for Favorites starts on (persistence_provider.dart:461); messages are never quick-saved (receive_controller.dart:137); Paste sends text, then a picture, then files (file_picker.dart:296); OLED switches the theme to dark (settings_tab_controller.dart:98); the Cancel confirmation appears only while sending (cancel_session_dialog.dart); the What's new dialog is not shown on first start (init.dart:332).
- Open questions: which platforms support drag and drop (home_page.dart:74 only creates a drop target; the plugin decides); the default port, multicast address and discovery timeout (defined in a shared package outside the app folder); whether "Delete from history" also deletes the file (receive_history_page.dart:221 only runs a history-entry action); when Apple devices show the location prompt. These are listed as Unknown in the Limitations section and the location permission section.
- Not read: the shared package that defines the network defaults.
- The Home, Send and Settings tab pages are missing from the artifacts as screens; they were written from code.
