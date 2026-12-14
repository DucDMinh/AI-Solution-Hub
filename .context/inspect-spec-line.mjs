import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const head = execSync('git show HEAD:SPECIFICATIONS.md', { encoding: 'utf8' }).split(/\r?\n/);
const work = readFileSync('SPECIFICATIONS.md', 'utf8').split(/\r?\n/);
const pick = (lines) => lines.find((line) => line.startsWith('CR-036 thêm API'));
console.log('HEAD:\n' + pick(head));
console.log('\nWORK:\n' + pick(work));
