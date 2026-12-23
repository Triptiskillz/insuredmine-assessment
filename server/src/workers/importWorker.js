// Runs in a worker thread, so parsing a large sheet never blocks API requests.
import { parentPort, workerData } from 'node:worker_threads';
import mongoose from 'mongoose';
import { parseFile } from '../lib/parseFile.js';
import { importRows } from '../services/importRows.js';

try {
  const rows = await parseFile(workerData.path, workerData.extension);
  // A worker cannot share the main thread's connection. Indexes are built by the server.
  await mongoose.connect(workerData.mongoUri, { autoIndex: false, autoCreate: false });
  const summary = await importRows(rows, (progress) => parentPort.postMessage({ progress }));
  parentPort.postMessage({ summary });
} catch (error) {
  if (!error.status) console.error('[import]', error);
  parentPort.postMessage({ status: error.status ?? 500, message: error.status ? error.message : 'Import failed' });
} finally {
  await mongoose.disconnect();
}
