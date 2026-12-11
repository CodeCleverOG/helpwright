# LocalSend

[LocalSend](https://github.com/localsend/localsend) is an open-source alternative to AirDrop: send files and text to nearby devices on the same network, on Android, iOS, macOS, Windows and Linux, without the internet.

- **App code:** [`localsend/localsend` at `44f48f18`](https://github.com/localsend/localsend/tree/44f48f18a5503c43873570ff489d27ff1983e198/app), folder `app`
- **Licence:** Apache 2.0, [LICENSE](LICENSE)
- **Docs version:** 1.19.0 r1

## What's here

- **Knowledge base:** 42 sections in [`.helpwright/kb/`](.helpwright/kb/): overview, navigation, limitations, 19 screens, 8 tasks, 5 settings, 1 concept, 4 permissions and troubleshooting
- **FAQs:** 29 in [`.helpwright/content/faq/`](.helpwright/content/faq/): 17 how-tos, 6 troubleshooting, 6 good-to-know
- **Export:** [`faq.json`](.helpwright/export/faq.json) for the app; [`kb.md`](.helpwright/export/support/kb.md), [`faq.md`](.helpwright/export/support/faq.md) and their `.docx` files for support tools

The scan explained 388 of the app's 412 UI items (94%), read its texts in 59 languages and found the 16 permissions it asks for. It names in its gaps what it couldn't read, and the agent opened the code for those where they changed what users see.

## Start here

- A task from the manual: [Send files](.helpwright/kb/tasks/send_files.md)
- A setting: [Receive settings](.helpwright/kb/settings/receive_settings.md)
- A FAQ: [How do I protect receiving with a PIN?](.helpwright/content/faq/require_a_pin.md)
- What users get: [`faq.md`](.helpwright/export/support/faq.md)
- How the agent worked, what it read in the code and what it couldn't settle: [`_report.md`](.helpwright/kb/_report.md)

## Check it against the code

```bash
git clone https://github.com/localsend/localsend.git
cd localsend && git checkout 44f48f18a5503c43873570ff489d27ff1983e198
cd app
```

Citations like `[code:lib/util/native/open_file.dart:17]` point at lines in that folder; `[ref:…]` ids point at facts in `.helpwright/artifacts/`.
