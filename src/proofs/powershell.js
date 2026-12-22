import { NOT_UTF8, NODE_JSON, bom, commit, gitInit, utf16 } from './helpers.js';

const WRITE = `[IO.File]::WriteAllText("$pwd\\a.json", '{"a":1}')`;
const mojibake = ({ acp }) => acp === 65001 && 'the system code page is already UTF-8';
const cp125x = ({ acp }) => !(acp >= 1250 && acp <= 1258) && `needs a cp125x system code page, this one is ${acp}`;

export default [
  {
    id: 'and-and', topic: 'syntax', shells: '5.1',
    claim: '`&&`, `||`, `? :` and `??` do not exist. The whole script is rejected, so the commands before them do not run either.',
    wrong: { shell: 'ps51', run: "'first'; node -p 1 && node -p 2", see: 'parser error, `first` is not printed', ok: (r) => r.code === 1 && r.out === '' && r.err.includes('InvalidEndOfLine') },
    right: { shell: 'ps51', run: 'node -p 1; if ($?) { node -p 2 }', ok: (r) => r.out === '1\n2\n' },
  },
  {
    id: 'env-prefix', topic: 'syntax', shells: '5.1',
    claim: '`NAME=value command` and `export` are not PowerShell.',
    wrong: { shell: 'ps51', run: 'NODE_ENV=test node -p process.env.NODE_ENV', see: 'CommandNotFoundException', ok: (r) => r.code === 1 && r.err.includes('CommandNotFoundException') },
    right: { shell: 'ps51', run: "$env:NODE_ENV = 'test'; node -p process.env.NODE_ENV", ok: (r) => r.out === 'test\n' },
  },
  {
    id: 'heredoc-in-ps', topic: 'syntax', shells: '5.1',
    claim: 'A bash heredoc is a parser error. The here-string is the equivalent; its closing `\'@` must be the first thing on its line.',
    wrong: [
      { shell: 'ps51', run: "node - <<'EOF'\nconsole.log(1)\nEOF", see: 'parser error', ok: (r) => r.code === 1 && r.err.includes('ParserError') },
      { shell: 'ps51', run: "  @'\n  console.log(1)\n  '@ | node -", see: 'parser error: the closing mark is indented', ok: (r) => r.code === 1 && r.err.includes('ParserError') },
    ],
    right: { shell: 'ps51', run: "@'\nconsole.log(\"a b\")\n'@ | node -", ok: (r) => r.out === 'a b\n' },
  },
  {
    id: 'dev-null-in-ps', topic: 'syntax', shells: '5.1',
    claim: '`/dev/null` is an ordinary path here, and `nul` is not accepted either.',
    wrong: [
      { shell: 'ps51', run: 'node -p 1 2>/dev/null', see: 'DirectoryNotFoundException for C:\\dev\\null, the command does not run', ok: (r) => r.code === 1 && r.out === '' && r.err.includes('DirectoryNotFoundException') },
      { shell: 'ps51', run: 'node -p 1 > nul', see: 'NotSupportedException', ok: (r) => r.err.includes('NotSupportedException') },
    ],
    right: { shell: 'ps51', run: 'node -p 1 2>$null', ok: (r) => r.out === '1\n' },
  },
  {
    id: 'string-variables', topic: 'syntax', shells: '5.1',
    claim: 'In double quotes `$name:` is read as a drive and `$name_old` as another variable.',
    wrong: [
      { shell: 'ps51', run: '$name = \'x\'; "$name: done"', see: 'parser error', ok: (r) => r.code === 1 && r.err.includes('InvalidVariableReferenceWithDrive') },
      { shell: 'ps51', run: '$name = \'x\'; "[$name_old]"', see: 'prints `[]`', ok: (r) => r.out === '[]\n' },
    ],
    right: { shell: 'ps51', run: '$name = \'x\'; "${name}: done [${name}_old]"', ok: (r) => r.out === 'x: done [x_old]\n' },
  },
  {
    id: 'quoted-program', topic: 'syntax', shells: '5.1',
    claim: 'A quoted path is only a string until you put `&` before it.',
    setup: ({ write }) => write('my tool.cmd', '@echo ran %1\r\n'),
    wrong: { shell: 'ps51', run: '".\\my tool.cmd" -v', see: 'parser error', ok: (r) => r.code === 1 && r.err.includes('UnexpectedToken') },
    right: { shell: 'ps51', run: '& ".\\my tool.cmd" -v', ok: (r) => r.out === 'ran -v\n' },
  },

  {
    id: 'redirect-utf16', topic: 'encoding', shells: '5.1',
    claim: '`>`, `>>` and `Out-File` write UTF-16 with a BOM.',
    wrong: { shell: 'ps51', run: `'{"a":1}' > a.json; ${NODE_JSON}`, show: '\'{"a":1}\' > a.json', see: 'the file starts with FF FE, JSON.parse fails', ok: (r, { read }) => utf16(read('a.json')) && r.err.includes('SyntaxError') },
    right: { shell: 'ps51', run: `${WRITE}; ${NODE_JSON}`, show: WRITE, ok: (r) => r.out === '{ a: 1 }\n' },
  },
  {
    id: 'utf8-has-bom', topic: 'encoding', shells: '5.1',
    claim: '`-Encoding utf8` means UTF-8 with a BOM. `JSON.parse` in Node, for one, rejects it.',
    wrong: { shell: 'ps51', run: `'{"a":1}' | Set-Content a.json -Encoding utf8; ${NODE_JSON}`, show: '\'{"a":1}\' | Set-Content a.json -Encoding utf8', see: 'the file starts with EF BB BF, JSON.parse fails', ok: (r, { read }) => bom(read('a.json')) && r.err.includes('SyntaxError') },
    right: { shell: 'ps51', run: `${WRITE}; ${NODE_JSON}`, show: WRITE, ok: (r) => r.out === '{ a: 1 }\n' },
  },
  {
    id: 'set-content-ansi', topic: 'encoding', shells: '5.1', when: mojibake,
    claim: '`Set-Content` without `-Encoding` writes the system code page, not UTF-8.',
    wrong: { shell: 'ps51', run: "\"a$([char]0x2014)b\" | Set-Content a.txt", see: 'an em dash becomes one byte or `?`, invalid as UTF-8', ok: (r, { read }) => !read('a.txt').toString('utf8').includes('—') },
    right: { shell: 'ps51', run: '[IO.File]::WriteAllText("$pwd\\a.txt", "a$([char]0x2014)b")', ok: (r, { read }) => read('a.txt').toString('utf8') === 'a—b' },
  },
  {
    id: 'edit-roundtrip', topic: 'encoding', shells: '5.1', when: mojibake,
    claim: '`Get-Content` reads UTF-8 without a BOM as the system code page, so a read-replace-write edit destroys every non-ASCII character. It also turns LF into CRLF.',
    setup: ({ write }) => write('a.txt', 'é — x\nend\n'),
    wrong: { shell: 'ps51', run: "(Get-Content a.txt) -replace 'x', 'y' | Set-Content a.txt -Encoding utf8", see: 'every non-ASCII character is garbled, LF became CRLF', ok: (r, { read }) => !read('a.txt').toString('utf8').includes('é') && read('a.txt').includes('\r\n') },
    right: { shell: 'ps51', setup: ({ write }) => write('a.txt', 'é — x\nend\n'), run: '$p = "$pwd\\a.txt"; [IO.File]::WriteAllText($p, [IO.File]::ReadAllText($p).Replace(\'x\', \'y\'))', ok: (r, { read }) => read('a.txt').toString('utf8') === 'é — y\nend\n' },
  },
  {
    id: 'append-mixed', topic: 'encoding', shells: '5.1',
    claim: '`>>` appends UTF-16 to a UTF-8 file, so the file is now broken in the middle.',
    setup: ({ write }) => write('log.txt', 'one\n'),
    wrong: { shell: 'ps51', run: "'two' >> log.txt", see: 'NUL bytes after `one`', ok: (r, { read }) => read('log.txt').includes(0) },
    right: { shell: 'ps51', setup: ({ write }) => write('log.txt', 'one\n'), run: '[IO.File]::AppendAllText("$pwd\\log.txt", "two`n")', ok: (r, { read }) => read('log.txt').toString() === 'one\ntwo\n' },
  },
  {
    id: 'script-without-bom', topic: 'encoding', shells: '5.1', when: cp125x,
    claim: 'A `.ps1` saved as UTF-8 without a BOM is read in the system code page. The last byte of an em dash becomes a curly quote, and PowerShell accepts that as a real quote.',
    setup: ({ write }) => { write('plain.ps1', '"a — b"\n"next"\n'); write('bom.ps1', '\ufeff"a — b"\n"next"\n'); write('ascii.ps1', '"a - b"\n"next"\n'); },
    wrong: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Bypass -File plain.ps1; $LASTEXITCODE', show: 'powershell -NoProfile -ExecutionPolicy Bypass -File plain.ps1', see: 'parser error far from the dash', ok: (r) => r.out === '1\n' && r.err.includes('TerminatorExpectedAtEndOfString') },
    right: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Bypass -File ascii.ps1; powershell -NoProfile -ExecutionPolicy Bypass -File bom.ps1; $LASTEXITCODE', show: 'powershell -NoProfile -ExecutionPolicy Bypass -File ascii.ps1', note: 'Keep scripts ASCII, or save them with a BOM (both were run).', ok: (r) => r.out.split('next\n').length === 3 && r.out.endsWith('0\n') },
  },
  {
    id: 'redirect-patch', topic: 'encoding', shells: '5.1',
    claim: '`>` decodes and re-encodes what a program prints, so patches, archives and images saved with it are damaged.',
    setup: ({ write, run }) => { write('f.txt', 'one\n'); run(gitInit); commit(run); write('f.txt', 'two\n'); },
    wrong: { shell: 'ps51', run: 'git diff > p.patch; git apply -R p.patch; $LASTEXITCODE', show: 'git diff > p.patch', see: '`git apply`: No valid patches in input', ok: (r) => r.out === '128\n' },
    right: { shell: 'ps51', run: 'git diff --output=q.patch; git apply -R q.patch; $LASTEXITCODE', show: 'git diff --output=q.patch', note: 'Or let cmd redirect: `cmd /c "git diff > q.patch"`.', ok: (r) => r.out === '0\n' },
  },
  {
    id: 'dotnet-directory', topic: 'encoding', shells: '5.1',
    claim: '`[IO.File]` and other .NET calls ignore `cd`. A relative path is resolved against the folder where PowerShell started.',
    setup: ({ mkdir }) => mkdir('sub'),
    wrong: { shell: 'ps51', run: "cd sub; [IO.File]::WriteAllText('a.txt', 'x')", see: 'the file is written to the parent folder', ok: (r, { has }) => has('a.txt') && !has('sub/a.txt') },
    right: { shell: 'ps51', run: 'cd sub; [IO.File]::WriteAllText("$pwd\\b.txt", \'x\')', ok: (r, { has }) => has('sub/b.txt') },
  },
  {
    id: 'pipe-to-program', topic: 'encoding', shells: '5.1',
    claim: 'Text piped into a program is sent as ASCII: every other character becomes `?`.',
    wrong: { shell: 'ps51', run: '"$([char]0x43f)$([char]0x2192)" | node -e "process.stdin.pipe(process.stdout)"', see: 'prints `??`', ok: (r) => r.out === '??\n' },
    right: { shell: 'ps51', run: '$OutputEncoding = New-Object Text.UTF8Encoding $false; "$([char]0x43f)$([char]0x2192)" | node -e "process.stdin.pipe(process.stdout)"', show: '$OutputEncoding = New-Object Text.UTF8Encoding $false', note: '`[Text.Encoding]::UTF8` also works but sends a BOM first.', ok: (r) => r.out === 'п→\n' },
  },
  {
    id: 'program-output', topic: 'encoding', shells: '5.1', when: ({ oem }) => oem === 65001 && NOT_UTF8,
    claim: 'Output captured from a UTF-8 program (node, git, python) is decoded with the console code page.',
    wrong: { shell: 'ps51', run: '$x = node -p "String.fromCharCode(0x43f, 0x2192)"; $x.Length', see: 'garbled text, 2 characters became 5', ok: (r) => r.out === '5\n' },
    right: { shell: 'ps51', run: '[Console]::OutputEncoding = [Text.Encoding]::UTF8; $x = node -p "String.fromCharCode(0x43f, 0x2192)"; $x.Length', show: '[Console]::OutputEncoding = [Text.Encoding]::UTF8', ok: (r) => r.out.endsWith('2\n') },
  },

  {
    id: 'quotes-stripped', topic: 'quoting', shells: '5.1',
    claim: 'Double quotes inside an argument for a program disappear, and the argument may fall apart at its spaces.',
    setup: ({ run }) => run(gitInit),
    wrong: { shell: 'ps51', run: "git commit --allow-empty -m 'fix \"two words\" here'", see: "pathspec 'words here' did not match", ok: (r) => r.code === 1 && r.err.includes('pathspec') },
    right: { shell: 'ps51', run: "@'\nfix \"two words\" here\n'@ | git commit --allow-empty -q -F -; git log -1 --format=%B", show: "@'\nfix \"two words\" here\n'@ | git commit --allow-empty -q -F -", note: 'For non-ASCII text set `$OutputEncoding` first, see pipe-to-program.', ok: (r) => r.out.includes('fix "two words" here') },
  },
  {
    id: 'quotes-backslash', topic: 'quoting', shells: '5.1',
    claim: 'Writing `\\"` is not a safe repair: it works only if some space is outside the quoted parts, or there is no space at all.',
    wrong: { shell: 'ps51', run: "node -p 'process.argv.length' '{\\\"a\\\":\\\"b c\\\"}'", see: 'the JSON arrives as two arguments (`3` instead of `2`)', ok: (r) => r.out === '3\n' },
    right: [
      { shell: 'ps51', run: "'{\"a\":\"b c\"}' | node -e \"process.stdin.on('data', d => console.log(JSON.parse(d)))\"", note: 'Use standard input or a file.', ok: (r) => r.out === "{ a: 'b c' }\n" },
      { shell: 'ps51', run: 'node --% -p "process.argv[1]" "{\\"a\\":\\"b c\\"}"', note: 'After `--%` the rest of the line goes through as written; variables such as `$x` are not expanded.', ok: (r) => r.out === '{"a":"b c"}\n' },
    ],
  },
  {
    id: 'empty-argument', topic: 'quoting', shells: '5.1',
    claim: 'An empty string argument is dropped.',
    wrong: { shell: 'ps51', run: "node -p 'process.argv.length' '' x", see: '`2`, not `3`', ok: (r) => r.out === '2\n' },
    right: { shell: 'ps51', run: "node -p 'process.argv.length' '\"\"' x", ok: (r) => r.out === '3\n' },
  },
  {
    id: 'unquoted-braces', topic: 'quoting', shells: '5.1',
    claim: 'Unquoted `{0}` is a script block. `stash@{0}` reaches git as `stash@ -encodedCommand MAA= ...`.',
    wrong: { shell: 'ps51', run: "node -p 'process.argv.slice(1).join()' stash@{0} x", see: '`stash@,-encodedCommand,MAA=,...`', ok: (r) => r.out.startsWith('stash@,-encodedCommand') },
    right: { shell: 'ps51', run: "node -p 'process.argv.slice(1).join()' 'stash@{0}' x", ok: (r) => r.out === 'stash@{0},x\n' },
  },

  {
    id: 'native-failure-ignored', topic: 'exit codes', shells: '5.1',
    claim: "`$ErrorActionPreference = 'Stop'` does not stop after a program that fails.",
    wrong: { shell: 'ps51', run: "$ErrorActionPreference = 'Stop'; node -e 'process.exit(3)'; 'still here'", see: '`still here`, exit code 0', ok: (r) => r.code === 0 && r.out === 'still here\n' },
    right: { shell: 'ps51', run: "node -e 'process.exit(3)'; if ($LASTEXITCODE) { exit $LASTEXITCODE }; 'still here'", ok: (r) => r.code === 3 && r.out === '' },
  },
  {
    id: 'command-exit-code', topic: 'exit codes', shells: '5.1',
    claim: '`powershell -Command` returns 1 for any failure of the last command, not the program\'s own code.',
    wrong: { shell: 'ps51', run: "node -e 'process.exit(3)'", see: 'exit code 1', ok: (r) => r.code === 1 },
    right: { shell: 'ps51', run: "node -e 'process.exit(3)'; exit $LASTEXITCODE", ok: (r) => r.code === 3 },
  },
  {
    id: 'script-exit-code', topic: 'exit codes', shells: '5.1',
    claim: '`powershell -File x.ps1` returns 0 even if the last program in the script failed.',
    setup: ({ write }) => { write('a.ps1', 'node -e "process.exit(3)"\r\n'); write('b.ps1', 'node -e "process.exit(3)"\r\nexit $LASTEXITCODE\r\n'); },
    wrong: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Bypass -File a.ps1; $LASTEXITCODE', show: 'powershell -NoProfile -ExecutionPolicy Bypass -File a.ps1', see: 'exit code 0', ok: (r) => r.out === '0\n' },
    right: { shell: 'ps51', run: 'powershell -NoProfile -ExecutionPolicy Bypass -File b.ps1; $LASTEXITCODE', show: 'powershell -NoProfile -ExecutionPolicy Bypass -File b.ps1', note: '`b.ps1` ends with `exit $LASTEXITCODE`.', ok: (r) => r.out === '3\n' },
  },
  {
    id: 'select-first', topic: 'exit codes', shells: '5.1',
    claim: '`| Select-Object -First n` stops the program early and sets `$LASTEXITCODE` to -1, also for a run that was fine. `-Last n` keeps the real code, unlike `| tail` in bash.',
    wrong: { shell: 'ps51', run: "node -e 'for (let i = 0; i < 1e5; i++) console.log(i)' | Select-Object -First 1; $LASTEXITCODE", see: '`-1`', ok: (r) => r.out === '0\n-1\n' },
    right: { shell: 'ps51', run: "node -e 'console.log(1); process.exitCode = 3' | Select-Object -Last 1; $LASTEXITCODE", ok: (r) => r.out === '1\n3\n' },
  },
  {
    id: 'stderr-is-error', topic: 'exit codes', shells: '5.1',
    claim: '`2>&1` on a program turns each stderr line into an error record: `$?` becomes False although the program succeeded, and under `Stop` the script ends at the first warning. `2>$null` has the same effect under `Stop`.',
    wrong: [
      { shell: 'ps51', run: "node -e 'console.error(1)' 2>&1 | Out-Null; $?; $LASTEXITCODE", see: '`False`, then `0`', ok: (r) => r.out === 'False\n0\n' },
      { shell: 'ps51', run: "$ErrorActionPreference = 'Stop'; node -e 'console.error(1)' 2>&1; 'after'", see: 'NativeCommandError, `after` is not printed', ok: (r) => r.code === 1 && !r.out.includes('after') && r.err.includes('NativeCommandError') },
      { shell: 'ps51', run: "$ErrorActionPreference = 'Stop'; node -e 'console.error(1)' 2>$null; 'after'", see: 'the same', ok: (r) => r.code === 1 && !r.out.includes('after') },
    ],
    right: [
      { shell: 'ps51', run: "node -e 'console.error(1)'; $?", note: 'Leave stderr alone; an agent\'s shell tool captures it anyway.', ok: (r) => r.out === 'True\n' && r.err === '1\n' },
      { shell: 'ps51', run: 'cmd /c "node -e ""console.error(1)"" 2>&1"; $?', note: 'Merge the streams in cmd if you need one.', ok: (r) => r.out === '1\nTrue\n' },
    ],
  },

  {
    id: 'curl-alias', topic: 'aliases', shells: '5.1',
    claim: '`curl` and `wget` are aliases of Invoke-WebRequest and do not take curl options.',
    wrong: { shell: 'ps51', run: 'curl -sS $env:URL', see: 'NamedParameterNotFound', ok: (r) => r.code === 1 && r.err.includes('NamedParameterNotFound') },
    right: { shell: 'ps51', run: 'curl.exe -sS $env:URL', ok: (r) => r.out.trim() === '<p>hi</p>' },
    server: true,
  },
  {
    id: 'iwr-basic-parsing', topic: 'aliases', shells: '5.1',
    when: ({ ps51 }) => { const [, , build = 0, patch = 0] = (ps51 ?? '').split('.').map(Number); return (build < 26100 || (build === 26100 && patch < 7462)) && 'checked only on Windows builds from 26100 with the December 2025 update'; },
    claim: '`Invoke-WebRequest` asks for confirmation before it parses a page. A shell without a person answers with an error.',
    wrong: { shell: 'ps51', run: '(Invoke-WebRequest $env:URL).Content', see: 'InvalidOperation: a prompt in non-interactive mode', ok: (r) => r.code === 1 && r.err.includes('InvokeWebRequestCommand') },
    right: { shell: 'ps51', run: '(Invoke-WebRequest -UseBasicParsing $env:URL).Content', note: 'Or `curl.exe`. `Invoke-RestMethod` does not ask.', ok: (r) => r.out.trim() === '<p>hi</p>' },
    server: true,
  },
  {
    id: 'unix-flags', topic: 'aliases', shells: '5.1',
    claim: '`rm`, `ls`, `cp`, `cat` exist but are cmdlets: Unix options fail. (`mkdir -p a/b` does work.)',
    setup: ({ mkdir }) => mkdir('d/e'),
    wrong: { shell: 'ps51', run: 'ls -la; rm -rf d', see: 'NamedParameterNotFound twice, nothing is deleted', ok: (r, { has }) => r.err.split('NamedParameterNotFound').length === 3 && has('d') },
    right: { shell: 'ps51', run: 'mkdir -p x/y | Out-Null; Get-ChildItem -Force; Remove-Item -Recurse -Force d', show: 'Get-ChildItem -Force; Remove-Item -Recurse -Force d', ok: (r, { has }) => r.code === 0 && !has('d') && has('x/y') },
  },
  {
    id: 'where-alias', topic: 'aliases', shells: '5.1',
    claim: '`where` is Where-Object. `where node` prints nothing and reports success, which looks like "not installed".',
    wrong: { shell: 'ps51', run: 'where node', see: 'no output, exit code 0', ok: (r) => r.code === 0 && r.out === '' && r.err === '' },
    right: { shell: 'ps51', run: '(Get-Command node).Source; where.exe node', show: '(Get-Command node).Source', note: '`where.exe node` works too.', ok: (r) => r.out.toLowerCase().split('node.exe').length > 2 },
  },

  {
    id: 'brackets-in-path', topic: 'objects', shells: '5.1',
    claim: '`[id]` in a path (Next.js, SvelteKit routes) is a wildcard that means "i or d".',
    setup: ({ write }) => write('app/[id]/page.tsx', 'x'),
    wrong: { shell: 'ps51', run: "Test-Path 'app/[id]/page.tsx'; Get-Content 'app/[id]/page.tsx'", see: '`False`, ItemNotFound', ok: (r) => r.out === 'False\n' && r.err.includes('ItemNotFound') },
    right: { shell: 'ps51', run: "Get-Content -LiteralPath 'app/[id]/page.tsx'", ok: (r) => r.out === 'x\n' },
  },
  {
    id: 'brackets-delete', topic: 'objects', shells: '5.1',
    claim: 'The same wildcard with `Remove-Item` deletes a different folder without an error.',
    setup: ({ write }) => { write('app/[id]/k', 'x'); write('app/i/k', 'x'); },
    wrong: { shell: 'ps51', run: "Remove-Item 'app/[id]' -Recurse -Force", see: '`app/i` is gone, `app/[id]` is still there, exit code 0', ok: (r, { has }) => r.code === 0 && has('app/[id]/k') && !has('app/i') },
    right: { shell: 'ps51', run: "Remove-Item -LiteralPath 'app/[id]' -Recurse -Force", ok: (r, { has }) => !has('app/[id]') },
  },
  {
    id: 'json-depth', topic: 'objects', shells: '5.1',
    claim: '`ConvertTo-Json` stops at depth 2 and writes type names instead of the data, without a warning.',
    wrong: { shell: 'ps51', run: '@{a=@{b=@{c=@{d=1}}}} | ConvertTo-Json -Compress', see: '`"c":"System.Collections.Hashtable"`', ok: (r) => r.out.includes('"System.Collections.Hashtable"') && r.err === '' },
    right: { shell: 'ps51', run: '@{a=@{b=@{c=@{d=1}}}} | ConvertTo-Json -Compress -Depth 20', ok: (r) => r.out === '{"a":{"b":{"c":{"d":1}}}}\n' },
  },
  {
    id: 'json-one-item', topic: 'objects', shells: '5.1',
    claim: 'An array with one element loses its brackets when it is piped.',
    wrong: { shell: 'ps51', run: '@(@{a=1}) | ConvertTo-Json -Compress', see: '`{"a":1}`', ok: (r) => r.out === '{"a":1}\n' },
    right: { shell: 'ps51', run: 'ConvertTo-Json -Compress -InputObject @(@{a=1})', ok: (r) => r.out === '[{"a":1}]\n' },
  },
  {
    id: 'table-truncated', topic: 'objects', shells: '5.1',
    claim: 'Tables are cut to the console width. Long paths end in `...`.',
    setup: ({ write }) => write(`${'long-folder-name/'.repeat(6)}file.txt`, 'x'),
    wrong: { shell: 'ps51', run: 'Get-ChildItem -Recurse -File | Select-Object FullName, Length, Name', see: 'columns end in `...`', ok: (r) => r.out.includes('...') && !r.out.includes('long-folder-name\\file.txt') },
    right: { shell: 'ps51', run: 'Get-ChildItem -Recurse -File | ForEach-Object { $_.FullName }', ok: (r) => r.out.includes('long-folder-name\\file.txt') },
  },

  {
    id: 'ps7-operators', topic: 'PowerShell 7', shells: '7',
    claim: '`&&`, `||`, `? :` and `??` work.',
    right: { shell: 'ps7', run: 'node -p 1 && node -p 2; $true ? 3 : 4; $null ?? 5', ok: (r) => r.out === '1\n2\n3\n5\n' },
  },
  {
    id: 'ps7-encoding', topic: 'PowerShell 7', shells: '7',
    claim: '`>`, `Set-Content` and `Out-File` write UTF-8 without a BOM.',
    right: { shell: 'ps7', run: '"$([char]0x2014)" > a.txt; "$([char]0x2014)" | Set-Content b.txt', ok: (r, { read }) => ['a.txt', 'b.txt'].every((f) => read(f).toString('utf8').trimEnd() === '—' && !bom(read(f))) },
  },
  {
    id: 'ps7-quoting', topic: 'PowerShell 7', shells: '7',
    claim: 'From 7.3, double quotes and empty strings reach programs unchanged, so do not add `\\"`.',
    when: ({ ps7 }) => Number.parseFloat(ps7) < 7.3 && 'needs 7.3 or newer',
    right: { shell: 'ps7', run: "node -p 'process.argv.slice(1).join()' '{\"a\":\"b c\"}' '' x", ok: (r) => r.out === '{"a":"b c"},,x\n' },
  },
  {
    id: 'ps7-stderr', topic: 'PowerShell 7', shells: '7',
    claim: '`2>&1` on a program leaves `$?` True and does not end the script under `Stop`.',
    when: ({ ps7 }) => Number.parseFloat(ps7) < 7.2 && 'needs 7.2 or newer',
    right: { shell: 'ps7', run: "$ErrorActionPreference = 'Stop'; node -e 'console.error(1)' 2>&1 | Out-Null; $?", ok: (r) => r.out === 'True\n' },
  },
  {
    id: 'ps7-curl', topic: 'PowerShell 7', shells: '7',
    claim: '`curl` and `wget` are no longer aliases.',
    right: { shell: 'ps7', run: 'curl -sS $env:URL', ok: (r) => r.out.trim() === '<p>hi</p>' },
    server: true,
  },
];
