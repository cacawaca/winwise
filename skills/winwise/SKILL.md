---
name: winwise
description: Commands that fail or silently do the wrong thing on Windows, and the command to use instead. Use on Windows before writing PowerShell, Git Bash or cmd commands with quotes, paths, redirection, non-ASCII text, exit codes, background processes, symlinks or npm/python calls, and whenever a command fails there with a strange error, garbled text, "not recognized", EBUSY, EINVAL, "Filename too long" or an unexpected "C:/Program Files/Git/..." path.
---

# winwise

Everything here was run on Windows 11 (versions in the reference files). Names in brackets are proofs: `npx github:cacawaca/winwise show <name>`.
PowerShell means Windows PowerShell 5.1 unless it says 7.

**First, know the shell.** `$PSVersionTable.PSVersion` tells 5.1 from 7. Do not mix syntaxes: heredocs and `/dev/null` belong to bash,
`@'...'@` and `$null` to PowerShell. For anything with nested quotes, backslashes or more than a few lines, write a file with your
file tool and run the file. That avoids most of this page.

## Silent damage: no error, wrong result

| Do not | Because | Use |
| :- | :- | :- |
| PS: `Remove-Item 'app/[id]' -Recurse` | `[id]` is a wildcard: deletes `app/i` and `app/d` instead [brackets-delete, brackets-in-path] | `-LiteralPath 'app/[id]'`, for every cmdlet |
| PS: `(Get-Content f) -replace ... \| Set-Content f` | garbles non-ASCII text, LF becomes CRLF [edit-roundtrip, set-content-ansi] | your edit tool, or `[IO.File]::ReadAllText` / `WriteAllText` |
| PS: `git diff > p.patch`, `x > a.json` | UTF-16; `-Encoding utf8` adds a BOM that breaks JSON.parse [redirect-utf16, redirect-patch, utf8-has-bom, append-mixed] | `git diff --output=p.patch`; `[IO.File]::WriteAllText("$pwd\a.json", $text)` |
| PS: `[IO.File]::WriteAllText('a.txt', ...)` | relative to where PowerShell started, not to `cd` [dotnet-directory] | `"$pwd\a.txt"` |
| PS: `ConvertTo-Json` | cuts below depth 2; a piped one-item array loses `[]` [json-depth, json-one-item] | `ConvertTo-Json -Depth 20 -InputObject $x` |
| Bash: `cmd /c "..."` | opens an idle cmd, runs nothing, returns 0 [cmd-c] | `cmd //c "..."` |
| Bash: `sed -i` on a CRLF file | removes CR from every line [sed-strips-cr] | `sed -b -i` |
| Bash: `ln -s a b` | makes a copy [ln-copies] | folder: `cmd //c "mklink /J link target"` |
| Bash: `2> nul` | creates a file `nul` that breaks `git add -A` [nul-file] | `/dev/null`; delete with `rm nul` |
| Bash: `git commit -m @'...'@` | adds lines with `@` to the message [ps-herestring] | `git commit -F - <<'EOF'` |
| Bash: `chmod +x s.sh; git add s.sh` | the mode is not stored [chmod-lost] | `git add --chmod=+x s.sh` |
| `mv Button.js button.js` | Git sees no change, Linux builds fail [case-rename-git] | `git mv` |
| `git add .` with paths over 260 characters | skips the files, returns 0 [git-long-path] | `git -c core.longpaths=true add .` |
| Windows program starting `bash -c "..."` | `\\` becomes `\`, script cut near 8,186 characters [bash-c-backslashes, bash-c-length] | script file or standard input |

## Paths in Git Bash

- An argument that starts with `/` is rewritten: `/F` becomes `F:/`, `/repos/x` becomes `C:/Program Files/Git/repos/x`, `-v /c/src:/app` is mangled.
  Prefix that one command with `MSYS_NO_PATHCONV=1`, or write `//F`. For `gh api`, drop the first slash. [slash-options, api-path]
- `git show origin/main:.gitignore` fails for the same reason (branch with `/`, file with a dot first); same prefix. [git-ref-dot-path]
- Do not `export` it: `/tmp/x` and `/c/x` arguments then stop working too. [no-pathconv-tmp]
- `/tmp` is `%TEMP%` in bash, but `C:\tmp` inside code and for other tools. Pass paths as arguments or use `$(cygpath -m "$f")`. [tmp-in-code]
- `C:\Users\x` without quotes loses its backslashes. Write `C:/Users/x`. [unquoted-backslash]

## Encoding

- Save a `.ps1` for 5.1 as ASCII or with a BOM. A dash such as U+2014 in a file without one is a syntax error. [script-without-bom]
- Before piping or capturing non-ASCII text in 5.1: `$OutputEncoding = [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false`.
  [pipe-to-program, program-output]
- Python: `PYTHONUTF8=1` for output, `encoding='utf-8'` in `open()`. [python-print, python-open]

## Processes, locks, links, names

- End a tree with `taskkill /PID <pid> /T /F` (`//PID` in Git Bash). A plain kill leaves the server running. Never `/IM node.exe`: that can end you. [kill-tree]
- `$!` in Git Bash is not a Windows PID. Use `$(cat /proc/$!/winpid)`. [background-pid]
- EBUSY or EPERM on a folder: a running process has it as current directory. Stop that one, do not retry. [folder-in-use]
- A running `.exe` cannot be overwritten, but it can be renamed. [exe-in-use]
- `New-Item -ItemType Junction` needs no rights, `SymbolicLink` does in 5.1. [symlink-rights]
- `Rename-Item Lib lib` fails for folders: go through a third name. Avoid the names aux, con, nul, prn. [case-rename-folder, reserved-names]

## Programs

- Node: `spawn('npm')` is ENOENT, `npm.cmd` is EINVAL. Use `shell: true` with trusted arguments. [spawn-npm]
- `npm` blocked by the execution policy: run `npm.cmd`. Do not change the policy. [npm-ps1-policy]
- package.json scripts run in cmd: no `NAME=x cmd`. [npm-script-env]
- `python3` may be a Store placeholder ("Python was not found"). Use `python` or `py -3`. [python3-alias]
- `timeout`, `find`, `sort` are other programs outside Git Bash. `TZ=Area/City` does not work inside it. [same-name, timezone-names]
- cmd: `set "A=b" && x`, double quotes only, `&` not `;`, quote `"pkg@^1.2"`, `||` instead of `%ERRORLEVEL%` on the same line.
  [cmd-set-space, cmd-quotes, cmd-semicolon, cmd-errorlevel]

## Line endings

- Git often checks out CRLF. Add `*.sh text eol=lf` to `.gitattributes`. [autocrlf]
- Git Bash runs CRLF scripts happily, Linux does not. Check with `file x.sh`; `grep $'\r'` finds nothing without `-U`. [crlf-script, grep-cr]
- `read` keeps a CR at the end of the value: use `tr -d '\r'`. [crlf-values]

## PowerShell syntax

- 5.1 has no `&&`, `||`, `? :`, `??`; one of them and nothing in the script runs. Use `a; if ($?) { b }`. [and-and]
- `$env:NAME = 'x'; cmd` instead of `NAME=x cmd`. `2>$null` instead of `2>/dev/null` or `> nul`. [env-prefix, dev-null-in-ps]
- Here-string instead of a heredoc; the closing `'@` starts its line, no indent. [heredoc-in-ps]
- `& "C:\path with space\x.exe"`; `"${name}: x"`, not `"$name: x"`; `'stash@{0}'` in quotes. [quoted-program, string-variables, unquoted-braces]
- `curl.exe`, `where.exe`: the bare names are aliases, and `where x` prints nothing. `rm -rf` and `ls -la` fail. [curl-alias, where-alias, unix-flags]
- `Invoke-WebRequest` needs `-UseBasicParsing`, otherwise it wants to ask a question and fails. [iwr-basic-parsing]
- Output tables cut long paths. End with `| ForEach-Object { $_.FullName }`. [table-truncated]

## Quotes for programs in 5.1

`git commit -m 'fix "x y"'`, `node -e '... "a b" ...'` and inline JSON lose their double quotes, and `''` disappears. `\"` works only sometimes.
Pipe a here-string (`... | git commit -F -`, `... | node -`) or use a file. [quotes-stripped, quotes-backslash, empty-argument]

## Exit codes in 5.1

- `$ErrorActionPreference = 'Stop'` ignores failed programs. Add `if ($LASTEXITCODE) { exit $LASTEXITCODE }`. [native-failure-ignored]
- `-Command` turns code 3 into 1 and `-File` turns it into 0, unless the script ends with `exit $LASTEXITCODE`. [command-exit-code, script-exit-code]
- `2>&1` on a program makes `$?` False after a success, and under `Stop` ends the script. Leave it out. [stderr-is-error]
- `| Select-Object -First 5` gives -1. `-Last 5` keeps the real code. [select-first]

## PowerShell 7

These problems are gone: `&&` works, `>` writes UTF-8 without a BOM, quotes arrive intact (7.3+, so no `\"`), `2>&1` is harmless, `curl` is curl.
These five were not run on the test PC. [ps7-operators, ps7-encoding, ps7-quoting, ps7-stderr, ps7-curl]

## Your tool may change the defaults

Claude Code 2.1.332 starts 5.1 so that `>` writes UTF-8 with a BOM and pipes and captured output are UTF-8. Scripts, hooks and other
agents get the plain behaviour above.

## More

Read only the file you need: [PowerShell](references/powershell.md), [Git Bash](references/git-bash.md), [files and Git](references/files-git.md),
[npm, Python, processes, cmd](references/programs.md). If a rule here looks wrong on this PC, run `npx github:cacawaca/winwise verify <name>`.
