// Help and doctor must agree on names, including skills linked from another checkout.
import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export function skillDirs(root) {
  const dir = path.join(root, '.claude', 'skills');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => {
    // stat follows directory symlinks. A dangling link cannot provide a skill.
    try { return statSync(path.join(dir, name)).isDirectory(); }
    catch { return false; }
  }).sort();
}

export function lifecycleNames(declared = '') {
  return declared.split(',').map((s) => s.trim()).filter(Boolean);
}
