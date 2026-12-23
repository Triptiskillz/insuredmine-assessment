import { Worker } from 'node:worker_threads';
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';

const WORKER = new URL('../workers/importWorker.js', import.meta.url);

export function runImport(path, extension, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER, { workerData: { path, extension, mongoUri: config.mongoUri } });
    worker.on('message', ({ progress, summary, status, message }) => {
      if (progress) onProgress(progress);
      else if (summary) resolve(summary);
      else reject(new HttpError(status, message));
    });
    worker.once('error', reject);
    // Has no effect if a message has already settled the promise.
    worker.once('exit', (code) => reject(new Error(`Import worker stopped with code ${code}`)));
  });
}
