import { Router } from 'express';
import { config } from '../config.js';

let latest = { cpu: null, checkedAt: null, restarts: 0, lastRestart: null };
process.on('message', ({ type, ...reading }) => {
  if (type === 'cpu') latest = reading;
});

export const systemRouter = Router();

systemRouter.get('/cpu', (req, res) => {
  res.json({ ...latest, threshold: config.cpuThreshold, pid: process.pid });
});

// Off by default: blocks the server on purpose to demonstrate the automatic restart.
if (config.enableCpuTest) {
  systemRouter.post('/cpu-test', (req, res) => {
    res.status(202).json({ message: 'Using 100% CPU for 30 seconds or until restarted' });
    setTimeout(() => {
      const end = Date.now() + 30_000;
      while (Date.now() < end);
    }, 100);
  });
}
