// Runs the API as a child process, measures its CPU, and replaces it when usage
// stays at or above the threshold. Measuring from outside the API process means
// this still works when the API's event loop is completely blocked.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createCpuGuard } from './lib/cpuGuard.js';
import { createCpuMeter } from './lib/cpuMeter.js';

const SERVER = fileURLToPath(new URL('./server.js', import.meta.url));
const KILL_AFTER_MS = 5000;
const RESPAWN_DELAY_MS = 1000;

let child;
let stopping = false;
let restarts = 0;
let lastRestart = null;

function start() {
  const current = fork(SERVER);
  child = current;
  const guard = createCpuGuard(config.cpuThreshold, config.cpuStrikes);
  let replacing = false;
  let timer;
  let measure;

  const reportCpu = (cpu) => {
    if (current.exitCode !== null || replacing) return;
    const rounded = Math.round(cpu * 10) / 10;
    if (current.connected) {
      current.send({ type: 'cpu', cpu: rounded, checkedAt: new Date(), restarts, lastRestart }, () => {});
    }
    if (guard(cpu)) {
      replacing = true;
      restarts += 1;
      lastRestart = { at: new Date(), cpu: rounded };
      console.warn(`[supervisor] CPU at ${rounded}% for ${config.cpuStrikes} checks, restarting server`);
      stop(current);
    }
  };

  const check = async () => {
    try {
      if (!measure) measure = await createCpuMeter(current.pid);
      else reportCpu(await measure());
    } catch {
      // The process has just exited; the exit handler below takes over.
    }
    if (!replacing && current.exitCode === null && current.signalCode === null) timer = setTimeout(check, config.cpuCheckMs);
  };
  timer = setTimeout(check, config.cpuCheckMs);

  current.on('exit', (code, signal) => {
    clearTimeout(timer);
    if (stopping) process.exit(0);
    console.warn(`[supervisor] server exited (${signal ?? code}), starting a new one`);
    setTimeout(() => { if (!stopping) start(); }, replacing ? 0 : RESPAWN_DELAY_MS);
  });
}

// Ask politely first; a blocked event loop never sees SIGTERM, so then force it.
function stop(target) {
  target.kill('SIGTERM');
  setTimeout(() => {
    if (target.exitCode === null && target.signalCode === null) target.kill('SIGKILL');
  }, KILL_AFTER_MS).unref();
}

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    if (!child || child.exitCode !== null || child.signalCode !== null) process.exit(0);
    stop(child);
  });
}

start();
