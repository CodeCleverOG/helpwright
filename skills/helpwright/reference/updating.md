# Updating the docs after a code change

Workflow C in `SKILL.md`. The aim: the manual and the FAQs say what the new code does, and nothing else in them moves. A person approves only what changed, so every word you change costs their time.

## What `helpwright diff` tells you

`helpwright diff` runs after `helpwright scan`. It asks git which files changed since the commit the FAQs were approved at (saved in `.helpwright/content.lock`), compares each function's tokens in the old and new version (formatting, comments and moved code don't count), follows each changed function to the taps that reach it and their screens, and compares the old and new facts by id.

| Group | What it means | What you do |
|---|---|---|
| **Stale** | A fact the section or FAQ cites was removed or changed, or a code line it cites changed. `(text only)`: only the words changed. | Rewrite the parts the reasons name. For text only, update the words and the bold text before the `[ref:…]`. When code behind it changed too, read the listed `git diff` ranges as for a check item. |
| **Check** | Only code behind it changed: a function a tap it cites reaches, or code of its screen. The facts are the same. A FAQ is also here when its section is stale or to check: what it says itself didn't change. | Read the listed `git diff` ranges. Edit only if what users see or do changed (a new rule, a new message, a step that saves or discards something). For a FAQ whose section is stale: after rewriting the section, read whether the answer still holds. |
| **New, not documented yet** | A fact the base didn't have, which no section cites. | Write it in its screen's section, cite it, give it FAQs. If it isn't for users, list it under "Left out of the manual". |
| **Shared code changed** | A function more than 10 taps reach (a toast helper, a network wrapper). | Read it once. Write only a change users notice, in the section that owns it, not in every FAQ. |
| **Unlinked code** | Changed code no fact or screen leads to (models, services, setup). | Look once at what the diff changed. Most of it says nothing new to users; when it does, find the screen it shows on. |
| **Moved citations** | A cited code line moved, unchanged. | Nothing: `helpwright validate --fix` renumbers it. |
| **Not read** | A file that doesn't parse. | Tell the user; Helpwright can't see what changed in it. |

Exit code 2 means something is listed; 0 means nothing to update (moved citations alone are 0).

**When it falls back** (no base commit: the project isn't in git, the commit is gone after a rebase, or nothing was approved yet), it compares with what the lock says was approved, and its notes say what it can't see. Tell the user. A full read of the screens it lists is then safer than trusting it.

## Rules

- **Touch only what is listed.** Don't improve, reword or reorder sections the diff doesn't name, even when you'd write them differently now.
- **Re-check each citation in a sentence you change.** A removed button's code line doesn't prove the sentence that says it's gone or what to do instead; cite what does, or cite nothing ("Rules" in `SKILL.md`).
- **Read only the listed ranges.** `git diff <commit> -- <file>` shows what changed; open more of the file only to understand those lines.
- **A check item you judge unchanged** still goes in the report, with one line on why.
- **Never approve on your own,** never edit `.helpwright/content.lock`, never write `status: approved`; approve only on the user's clear yes in chat ("Approving for the user" in `SKILL.md`). A FAQ you change becomes a draft again; one you leave stays approved. End with the next prompts, "Export the docs" first; when they ask to export, ask them to approve and export once they say yes ("Export and approval" in `SKILL.md`). The approval also stamps the docs with the app's version (`2.5.0 r1`); if the version changed and no FAQ changed, `helpwright approve --all` still asks to stamp them before export.
- **Don't scan or diff again to make the list shorter.** After `helpwright validate --fix`, a second `helpwright diff` lists the same items until a person approves.

## Report: the Update part

Add this under the report's other parts:

```markdown
## Update (<date>, base <commit>)

### Changed
- `<file>`: <what changed for users>, because <diff item>

### Checked, unchanged
- `<file>`: read <function>, <why users see no difference>

### New
- `<fact id>` → `<file>`

### Not done
- <anything you could not settle, with why>
```
