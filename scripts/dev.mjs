#!/usr/bin/env node
import { spawn } from 'node:child_process';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
  green: '\x1b[32m',
  gray: '\x1b[90m',
};

const URLS = [
  { label: 'API',           url: 'http://localhost:3000/api/v1',       color: c.blue },
  { label: 'API health',    url: 'http://localhost:3000/api/v1/health', color: c.blue },
  { label: 'API Swagger',   url: 'http://localhost:3000/api/docs',     color: c.blue },
  { label: 'Web',           url: 'http://localhost:3001',              color: c.green },
];

const line = c.gray + '─'.repeat(60) + c.reset;
console.log('');
console.log(line);
console.log(`${c.bold}Starting dev servers${c.reset}`);
console.log(line);
for (const { label, url, color } of URLS) {
  console.log(`  ${color}${label.padEnd(12, ' ')}${c.reset} ${url}`);
}
console.log(line);
console.log(`${c.dim}Press Ctrl+C to stop both. Logs below are prefixed with ${c.reset}${c.blue}api${c.reset}${c.dim} or ${c.reset}${c.green}web${c.reset}${c.dim}.${c.reset}`);
console.log('');

const child = spawn(
  'pnpm',
  ['exec', 'concurrently', '-n', 'api,web', '-c', 'blue,green',
   'pnpm dev:api', 'pnpm dev:web'],
  { stdio: 'inherit', shell: false },
);

const forward = (sig) => () => child.kill(sig);
process.on('SIGINT', forward('SIGINT'));
process.on('SIGTERM', forward('SIGTERM'));

child.on('exit', (code) => process.exit(code ?? 0));
child.on('error', (err) => { console.error(err); process.exit(1); });
