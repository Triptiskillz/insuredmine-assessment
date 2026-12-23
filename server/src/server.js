import mongoose from 'mongoose';
import { IANAZone } from 'luxon';
import { app } from './app.js';
import { config } from './config.js';
import { allModels } from './models/index.js';
import { startScheduler } from './services/scheduler.js';

if (!IANAZone.isValidZone(config.timezone)) throw new Error(`APP_TIMEZONE "${config.timezone}" is not valid`);

await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10_000 });
await Promise.all(allModels.map((Model) => Model.init())); // unique indexes must exist before any import

const stopScheduler = startScheduler();
const server = app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`[server] pid ${process.pid} listening on ${config.port}`);
});

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  stopScheduler();
  await new Promise((resolve) => {
    server.close(resolve);
    server.closeIdleConnections();
  });
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('disconnect', shutdown); // the supervisor has gone away
