import { isStoreAlias, onPath } from './shells.js';
import { facts, output } from './facts.js';

const git = (name) => { const env = { ...process.env }; delete env.MSYSTEM; return output('git', ['config', '--get', name], { env }); };

/** Looks at this PC without changing it. Returns [{ level: 'ok' | 'note' | 'warn', what, why? }]. */
export function doctor(known = facts(), config = git) {
  const found = [];
  const add = (level, what, why) => found.push({ level, what, ...(why && { why }) });

  add('ok', `Windows ${known.build}, Windows PowerShell ${known.ps51 ?? 'not found'}, Git ${known.git ?? 'not found'}, Node.js ${known.node}, Python ${known.python ?? 'not found'}`);
  if (known.ps7) add('ok', `PowerShell ${known.ps7}`);
  else add('note', 'PowerShell 7 is not installed', 'Write for 5.1: no `&&`, and `>` writes UTF-16. It can be installed next to 5.1.');
  if (!known.shells.bash) add('warn', 'Git Bash not found', 'Agents that use bash on Windows need Git for Windows.');

  const bashes = onPath('bash.exe');
  if (bashes[0] && /\\(System32|WindowsApps)\\/i.test(bashes[0])) add('warn', 'The first `bash` on PATH is the WSL launcher, not Git Bash', 'Paths, tools and line endings differ there. Start Git Bash by its full path.');
  else if (!bashes.length && known.shells.bash) add('note', '`bash` is not on PATH outside Git Bash', 'From PowerShell and cmd, start it by its full path.');

  if (known.storeStub) add('warn', `\`${/python3/i.test(known.storeStub) ? 'python3' : 'python'}\` in WindowsApps is a Microsoft Store placeholder`, 'It is on PATH but only prints "Python was not found". Use `python` or `py -3`, or turn the alias off in Settings > Apps > App execution aliases.');
  const pythons = onPath('python.exe').filter((file) => !isStoreAlias(file));
  if (pythons.length > 1) add('note', `${pythons.length} different python.exe on PATH`, '`pip` may belong to another one. Use `python -m pip`.');
  if (known.python && !known.pyUtf8 && known.acp !== 65001) add('note', `Python uses code page ${known.acp} for files and captured output`, 'Printing an emoji fails. Set PYTHONUTF8=1 for the command, and pass encoding="utf-8" to open().');

  if (known.git) {
    const crlf = config('core.autocrlf');
    if (crlf === 'true') add('note', 'core.autocrlf is true', 'Text files get CRLF on checkout. Put `*.sh text eol=lf` in .gitattributes.');
    if (config('core.longpaths') !== 'true') add('note', 'core.longpaths is not set', '`git add` skips files with long paths and still returns 0. Use `git -c core.longpaths=true ...`.');
    if (config('core.symlinks') === 'false') add('note', 'core.symlinks is false', 'Symlinks from a repository are checked out as small text files.');
  }
  if (known.longPaths === false) add('note', 'Long paths are off in Windows', 'Many programs stop at 260 characters. Keep the project close to the root of the drive.');
  if (known.devMode === false && !known.admin) add('note', 'Developer Mode is off', 'Symlinks need administrator rights. Use a junction for folders.');
  if (['Restricted', 'AllSigned'].includes(known.policy)) add('warn', `PowerShell execution policy is ${known.policy}`, '`npm` and `npx` are blocked in PowerShell. Use `npm.cmd` and `npx.cmd`.');
  if (known.oem !== 65001) add('note', `Console code page ${known.oem}, system code page ${known.acp}`, 'Windows PowerShell garbles UTF-8 output and files that have no BOM. See `winwise show program-output`.');
  return found;
}
