# winwise

![winwise: 78 Windows traps for AI agents, each one proven](docs/cover.svg)

**AI agents write commands for Linux and run them on Windows. Many of those commands do not fail, they quietly do something else.**

[Русская версия](README.ru.md)

A skill for Claude Code and other agents, plus a small command. It lists 78 traps of PowerShell 5.1 and 7, Git Bash, cmd, Git, npm and Python on Windows. Each has the wrong command, what happens, the command to use, and a proof you can run:

```console
$ npx github:cacawaca/winwise show brackets-delete
brackets-delete
The same wildcard with Remove-Item deletes a different folder without an error.

Wrong (ps51):
    Remove-Item 'app/[id]' -Recurse -Force
  -> app/i is gone, app/[id] is still there, exit code 0

Use (ps51):
    Remove-Item -LiteralPath 'app/[id]' -Recurse -Force
```

## Install in Claude Code

```
/plugin marketplace add cacawaca/winwise
/plugin install winwise@winwise
```

For other agents, copy the folder `skills/winwise` to where yours keeps its skills, or link to `SKILL.md` from AGENTS.md. The skill is plain text; the command needs Node.js 20 or newer. `SKILL.md` is about 110 lines, and the details are in four files that are read only when needed.

## Some of what is in it

| Command | What really happens |
| :- | :- |
| Git Bash: `cmd /c "npm test"` | runs nothing, returns 0 |
| Git Bash: `sed -i` on a CRLF file | changes every line |
| Git Bash: `ln -s a b` | makes a copy |
| Git Bash: `2> nul` | creates a file that breaks `git add -A` |
| PowerShell 5.1: `git diff > p.patch` | a patch that Git cannot read |
| PowerShell 5.1: `a && b` | nothing in the script runs, including the lines before |
| `git add .` with a very long path | leaves the file out, returns 0 |
| Node: `spawn('npm.cmd')` | EINVAL |

## Commands

| Command | Effect |
| :- | :- |
| `list [words]` | all traps, or those that contain the words |
| `show <name>` | one trap with its commands |
| `verify [names]` | run the proofs on your PC; `--jobs <n>` for how many at a time |
| `doctor` | read-only look at your PC: shells, code pages, Store placeholders for Python, Git settings, execution policy |
| `docs [--write]` | for contributors: check or rewrite the reference files |

`--json` works with `list`, `verify` and `doctor`. Exit codes: 0 ok, 1 a proof failed, a named proof could not run, or files are out of date, 2 bad usage.

Proofs run in new temporary folders and remove them. They change no system setting, and stop only processes they started. All of them took about two minutes on a busy PC, because PowerShell starts slowly.

## Beliefs that turned out wrong

Common advice, or what we expected, that did not survive a test (the npm one was checked by hand and has no proof in the set):

- "Write `\"` to keep quotes in PowerShell 5.1." It fails when every space is inside the quoted part: `'{\"a\":\"b c\"}'` arrives as two arguments.
- "Git Bash cannot run a script with CRLF." It can. Linux cannot, so a test in Git Bash proves nothing.
- "`grep $'\r'` finds CRLF files." In Git Bash it finds nothing without `-U`.
- "PowerShell swallows `--` in `npm run x -- --flag`." Not with npm 10.9.3.
- "Developer Mode lets you create symlinks without administrator rights." True for `mklink`, not for `New-Item` in 5.1.

## How the order was chosen

Commands that do damage without an error come first. The rest roughly follows how many issues in anthropics/claude-code and openai/codex name the topic **in the title** (GitHub search, 2026-12-22, open and closed, several keywords per topic, duplicates removed):

| Topic | claude-code + codex |
| :- | -: |
| locked files (EBUSY, EPERM) | 67 + 92 |
| leftover processes | 105 + 49 |
| Git Bash paths, `/tmp` | 97 + 17 |
| encoding | 74 + 28 |
| backslashes, cut commands | 76 + 13 |
| symlinks, junctions | 48 + 34 |
| npm, npx, spawn | 63 + 11 |
| line endings | 52 + 15 |
| python, python3 | 33 + 34 |
| execution policy | 6 + 35 |
| `nul` | 25 + 15 |
| quotes, here-strings | 29 + 8 |
| long paths | 15 + 10 |

Read this as a rough signal. Many of these issues are bugs in the products themselves, above all for locks and processes, so those two stand lower in the skill. `&&` cannot be searched, and titles with "exit code" were mostly about crashes, so they are not counted.

## Limits

- Tested on one PC: Windows 11 build 26300, PowerShell 5.1, Git 2.56, Node.js 22, Python 3.14, Russian code pages. 73 proofs passed. The 5 for PowerShell 7 were **not** run, because it was not installed; the reference marks them.
- Some traps depend on the version or settings. A proof that does not apply to your PC says "not run" and why.
- Whether an agent makes fewer mistakes with this skill was not measured.
- WSL is not covered.

Related: [windows-powershell-agent-skill](https://github.com/LukeTsengTW/windows-powershell-agent-skill) is a guide to writing good PowerShell, with adapters for several agents. Use it for longer PowerShell scripts.

A claim is wrong on your PC? Open an issue with the output of `winwise verify <name>`.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) · [spriteproof](https://github.com/cacawaca/spriteproof) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
