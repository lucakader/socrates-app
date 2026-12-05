import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
await mkdir(output, { recursive: true });
await cp(path.join(root, 'web'), output, { recursive: true });
await cp(path.join(root, 'skills/socratic-tutor'), path.join(output, 'skills/socratic-tutor'), { recursive: true });
