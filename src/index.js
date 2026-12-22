import powershell from './proofs/powershell.js';
import gitBash from './proofs/git-bash.js';
import filesGit from './proofs/files-git.js';
import programs from './proofs/programs.js';

export const groups = [
  { id: 'powershell', title: 'PowerShell', proofs: powershell },
  { id: 'git-bash', title: 'Git Bash', proofs: gitBash },
  { id: 'files-git', title: 'Files and Git', proofs: filesGit },
  { id: 'programs', title: 'npm, Python, processes and cmd', proofs: programs },
];
export const proofs = groups.flatMap((group) => group.proofs.map((proof) => ({ ...proof, group: group.id })));

export { verify, stepsOf, whyNot } from './verify.js';
export { facts, versions } from './facts.js';
export { doctor } from './doctor.js';
export { renderGroup } from './render.js';
