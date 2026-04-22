#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
};

const STATUS = {
  pass: { icon: '✓', color: c.green, label: 'PASS' },
  fail: { icon: '✗', color: c.red, label: 'FAIL' },
  skip: { icon: '○', color: c.yellow, label: 'SKIP' },
  run: { icon: '·', color: c.cyan, label: 'RUN ' },
};

const STEPS = [
  { name: 'lint',       cmd: 'pnpm', args: ['-r', '--if-present', 'run', 'lint'] },
  { name: 'typecheck',  cmd: 'pnpm', args: ['-r', '--if-present', 'run', 'typecheck'] },
  { name: 'build',      cmd: 'pnpm', args: ['-r', 'run', 'build'] },
  { name: 'unit tests', cmd: 'pnpm', args: ['-r', '--if-present', 'run', 'test'] },
  { name: 'smoke: api /health', run: smokeApiHealth, skippable: true },
];

function fmtDuration(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

const STEP_TIMEOUT_MS = 5 * 60 * 1000;

function runCommand(cmd, args) {
  return new Promise((resolve) => {
    const env = { ...process.env, CI: '1', NEXT_TELEMETRY_DISABLED: '1' };
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false, env });
    let output = '';
    child.stdout.on('data', (d) => { output += d.toString(); });
    child.stderr.on('data', (d) => { output += d.toString(); });

    const timer = setTimeout(() => {
      output += `\n\n[guard] step exceeded ${STEP_TIMEOUT_MS / 1000}s — killing. If the command is waiting for interactive input, that's the cause.`;
      child.kill('SIGKILL');
    }, STEP_TIMEOUT_MS);

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, output });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: 1, output: `spawn error: ${err.message}` });
    });
  });
}

async function smokeApiHealth() {
  const url = 'http://localhost:3000/api/v1/health';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      return { code: 1, output: `GET ${url} → ${res.status}\n${text}` };
    }
    let body;
    try { body = JSON.parse(text); } catch { body = null; }
    const status = body?.status ?? body?.data?.status;
    if (status === 'ok') {
      return { code: 0, output: `GET ${url} → 200 ok\n${text}` };
    }
    return { code: 1, output: `GET ${url} → 200 but status not "ok"\n${text}` };
  } catch (err) {
    if (err.name === 'AbortError' || /ECONNREFUSED|fetch failed/i.test(err.message)) {
      return { code: 2, output: `API not reachable at ${url} — skipped (start it with "pnpm dev:api")` };
    }
    return { code: 1, output: `smoke failed: ${err.message}` };
  } finally {
    clearTimeout(timer);
  }
}

function printHeader(step, i, total) {
  const tag = `${c.bold}[${i}/${total}]${c.reset}`;
  process.stdout.write(`${tag} ${STATUS.run.color}${STATUS.run.icon}${c.reset}  ${step.name} ${c.gray}…${c.reset}\n`);
}

function printResult(step, result, duration) {
  const icon = `${result.color}${result.icon}${c.reset}`;
  const label = `${result.color}${result.label}${c.reset}`;
  process.stdout.write(`      ${icon}  ${step.name} ${c.gray}(${fmtDuration(duration)})${c.reset}  ${label}\n`);
}

function printSummary(results) {
  const totalWidth = 48;
  const line = c.gray + '─'.repeat(totalWidth) + c.reset;
  console.log('\n' + line);
  console.log(`${c.bold}Guard summary${c.reset}`);
  console.log(line);
  for (const r of results) {
    const s = STATUS[r.status];
    const name = r.name.padEnd(24, ' ');
    const dur = fmtDuration(r.duration).padStart(8, ' ');
    console.log(`${s.color}${s.icon}${c.reset} ${name} ${c.gray}${dur}${c.reset}  ${s.color}${s.label}${c.reset}`);
  }
  console.log(line);
  const failed = results.filter(r => r.status === 'fail');
  const skipped = results.filter(r => r.status === 'skip');
  const passed = results.filter(r => r.status === 'pass');
  console.log(`${c.green}${passed.length} passed${c.reset}   ${c.red}${failed.length} failed${c.reset}   ${c.yellow}${skipped.length} skipped${c.reset}\n`);
  return { failed, skipped };
}

async function main() {
  const startAll = performance.now();
  console.log(`${c.bold}${c.blue}Running guard checks${c.reset} ${c.gray}(lint → typecheck → build → tests → smoke)${c.reset}\n`);

  const results = [];
  for (let i = 0; i < STEPS.length; i++) {
    const step = STEPS[i];
    printHeader(step, i + 1, STEPS.length);
    const start = performance.now();
    const { code, output } = step.run ? await step.run() : await runCommand(step.cmd, step.args);
    const duration = performance.now() - start;
    const status = code === 0 ? 'pass' : (step.skippable && code === 2) ? 'skip' : 'fail';
    const result = { ...STATUS[status], name: step.name, duration, output, status };
    printResult(step, result, duration);
    results.push(result);
  }

  const { failed, skipped } = printSummary(results);

  for (const r of failed) {
    console.log(`${c.red}${c.bold}── ${r.name} (failed) ──${c.reset}`);
    console.log(r.output.trim() || '(no output)');
    console.log();
  }
  for (const r of skipped) {
    console.log(`${c.yellow}── ${r.name} (skipped) ──${c.reset}`);
    console.log(c.dim + r.output.trim() + c.reset);
    console.log();
  }

  const totalDur = performance.now() - startAll;
  if (failed.length === 0) {
    console.log(`${c.green}${c.bold}OK${c.reset} — everything looks good ${c.gray}(${fmtDuration(totalDur)})${c.reset}`);
    process.exit(0);
  } else {
    console.log(`${c.red}${c.bold}BROKEN${c.reset} — ${failed.length} step(s) failed ${c.gray}(${fmtDuration(totalDur)})${c.reset}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`${c.red}guard runner crashed:${c.reset}`, err);
  process.exit(1);
});
