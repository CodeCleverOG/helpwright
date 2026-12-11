# Examples

What Helpwright produced for two open-source Flutter apps, exactly as the agent wrote it and as it was approved: nothing was edited by hand.

| App | What it is | Knowledge base | FAQs |
|---|---|---|---|
| [Compass](compass_app/) | Travel-booking sample by the Flutter team | 15 sections | 17 |
| [LocalSend](localsend/) | Open-source alternative to AirDrop, on every platform | 42 sections | 29 |

Each example holds the app's `.helpwright/` folder, as it would sit in the app's own repository:

| Folder | What it is |
|---|---|
| `.helpwright/artifacts/` | The scan: every screen, button, text, message and condition Helpwright found, with `file:line`, plus the gaps it couldn't read |
| `.helpwright/kb/` | The knowledge base: the app's user manual, written by the agent from the artifacts and the code |
| `.helpwright/content/faq/` | The FAQs, written from the knowledge base |
| `.helpwright/content.lock` | What was approved, so `helpwright diff` can tell which docs a code change affects |
| `.helpwright/export/` | What you ship: `faq.json` for the app, and `kb.docx`/`kb.md`, `faq.docx`/`faq.md` for support tools |

Both were made with Helpwright 0.1.0 in Claude Code with Claude Sonnet: `/helpwright Write the user manual for this app, then write the FAQs.`, then the FAQs were approved and exported. Each example's README names the app's commit, so you can check every citation against the code.

The apps belong to their authors and are not part of this repository. Each folder includes the app's licence, because the docs quote the app's own texts.
