import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import multer from 'multer';
import swaggerUi from 'swagger-ui-express';
import { config } from './config.js';
import { openapi } from './openapi.js';
import { messagesRouter } from './routes/messages.js';
import { policiesRouter } from './routes/policies.js';
import { systemRouter } from './routes/system.js';
import { uploadRouter } from './routes/upload.js';
import { getStats } from './services/stats.js';

export const app = express();
// The app runs on plain http locally, so the headers that force https are off.
app.use(helmet({ hsts: false, contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({ status: connected ? 'ok' : 'database unavailable' });
});
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'InsuredMine Assessment API',
  swaggerOptions: { defaultModelsExpandDepth: -1, displayRequestDuration: true },
}));
app.use('/api/upload', uploadRouter);
app.use('/api/policies', policiesRouter);
app.get('/api/stats', async (req, res) => res.json(await getStats()));
app.use('/api/messages', messagesRouter);
app.use('/api/system', systemRouter);

if (config.webDir) app.use(express.static(config.webDir));

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  let status = error.status ?? 500;
  if (error instanceof multer.MulterError) status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  let { message } = error;
  if (error.type === 'entity.parse.failed') message = 'The request body is not valid JSON';
  if (error.code === 'LIMIT_FILE_SIZE') message = `The file must be ${config.maxUploadMb} MB or smaller`;
  if (error.code === 'LIMIT_UNEXPECTED_FILE') message = 'Send one file in the "file" form field';
  if (status >= 500) {
    console.error(error);
    message = 'Something went wrong';
  }
  res.status(status).json({ error: message, fields: error.fields });
});
