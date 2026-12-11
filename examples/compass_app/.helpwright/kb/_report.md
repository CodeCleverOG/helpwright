# Helpwright run report

## What was written
- KB sections: 15 (overview 1, navigation 1, limitations 1, screens 6, tasks 6). No screens found only in the code.
- FAQs: 17 (how_to 8, problem 8, meaning 1). The review merged "where does my trip go" and "why is my list empty" into the open-a-saved-trip FAQ; nothing deleted.

## Helpwright's coverage
- `inventory.ui`: 64 explained, 64 linked, of 64. `inventory.strings`: 54 shown, 20 not UI, 191 not explained.
- Gaps: `unexplained_string` 191, `unreached_declaration` 442.
- Pages and tabs in the manual: 6 of 6 (no tabs). Flows 0 of 0, errors 0 of 0 (the errors file is empty; the 8 messages are cited in their tasks), permissions 0 of 0.

## Validation
Last `helpwright validate`: 0 errors, 5 warnings.
- UI text with no citation (4): "Try again" on the message buttons in the sign-in, sign-out and share tasks is a button inside a message that the artifacts do not list as its own fact; each is cited to the code line that has it. "Share Trip" in the trip screen's summary and questions is cited in the body.
- FAQ link warning (1): an answer links another FAQ in its own sentence; the answer reads fine without it.

## Left out of the manual
None. (The login screen's tilted pictures are mentioned as decoration.)

## FAQs you skipped
None: every task section has a FAQ (the app has no permission or troubleshooting sections).

## Gaps you opened
- Searched no kinds; the only gaps are `unexplained_string` (191) and `unreached_declaration` (442). Opened 0 entries.
- Left unread: both kinds, because they are strings and declarations the walk never reached, and each screen's own texts were already in its view.

## Source you read while writing the KB
| File | Lines | Why | Changed the manual |
|---|---|---|---|
| lib/ui/home/widgets/home_screen.dart, home_title.dart | all | list item tap and swipe had no label; heading and logout gate | yes |
| lib/ui/auth/logout/widgets/logout_button.dart, view_models/logout_viewmodel.dart | all, 10-60 | icon-only button; success path had no effect | yes (search cleared) |
| lib/ui/auth/login/widgets/login_screen.dart, view_models/login_viewmodel.dart | all | fields have no labels, prefilled text | yes |
| lib/ui/search_form/widgets/*.dart, view_models/search_form_viewmodel.dart | all | many buttons with missing labels, validity rule | yes |
| lib/ui/core/ui/search_bar.dart, home_button.dart, error_indicator.dart | all | unlabeled buttons, summary text | yes |
| lib/ui/results/widgets/results_screen.dart, result_card.dart | all | unlabeled buttons, back behaviour | yes |
| lib/ui/activities/widgets/*.dart, view_models/activities_viewmodel.dart | all, 95-140 | unlabeled checkbox and back button, Confirm rule | yes |
| lib/ui/booking/widgets/*.dart | all | unlabeled buttons, error buttons | yes |
| lib/routing/router.dart, routes.dart | all | redirect to sign-in, routes | yes |
| lib/ui/core/localization/applocalization.dart | 1-80 | texts for the heading and the selected count | yes |
| lib/domain/use_cases/booking/booking_share_use_case.dart | 1-40 | what is shared | yes |
| lib/data/repositories/auth/*.dart, lib/main.dart | partial | whether sign-in is checked, theme | open question remains |

About 28 code files opened. Citations in the KB: roughly 55 `[ref:]` and 40 `[code:]`.

## Source read after the KB
None opened. One fact already read (earlier choices kept on the search form) was added to kb.screen.results (search_form_viewmodel.dart:116) because a FAQ needed it there.

## Tokens (what this run read and wrote)
- Steps: about 40 tool calls.
- Largest reads: reading-artifacts.md (~23k chars), faq-format.md (~15k), kb-format.md (~14k), the activities/booking/router source batch (~30k), the six `show --brief` views (~25k together).
- Characters read once: Helpwright output about 60k, source about 75k, skill files about 62k. Written: KB about 27k, FAQs about 17k.
- Estimate: about 60k tokens read once. Billed tokens are much larger.

## For the reviewer
- Learned from code: the swipe deletes only right to left, without asking (home_screen.dart:106, 166); logout clears the stored search (logout_viewmodel.dart:33); Search needs a continent, dates and guests above 0 (search_form_viewmodel.dart:38); back on the Trip screen always goes home (booking_screen.dart:42); the date picker allows one year ahead (search_form_date.dart:34); the share text format (booking_share_use_case.dart:30).
- Open question: whether sign-in checks the email and password. One setup always accepts sign-in (data/repositories/auth/auth_repository_dev.dart), another sends them to a server (auth_repository_remote.dart:66). Which runs depends on how the app is started, which the screens don't show.
- Developer-only: debug logging, `main_development.dart` and `main_staging.dart`.
- Features that don't work yet: the search bar on the Search form screen does nothing when tapped (search_bar.dart:22, no `onTap` passed).
- Artifacts: the home logout button and the trip-list tap have no labels (icon-only and data); no artifact fact looked wrong.
