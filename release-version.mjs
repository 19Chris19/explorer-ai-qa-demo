import { readFileSync } from 'node:fs';

const versionPattern = new RegExp('^' + readFileSync(new URL('./release-semver.txt', import.meta.url), 'utf8').trim() + '$', 'u');

export function releaseVersionValid(version) {
  return typeof version === 'string' && versionPattern.test(version);
}

export function releaseTagValid(tag) {
  return typeof tag === 'string' && tag.startsWith('v') && releaseVersionValid(tag.slice(1));
}

export const isPrerelease = version => version.includes('-');
