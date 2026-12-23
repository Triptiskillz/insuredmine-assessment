import { unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname } from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from '../lib/httpError.js';
import { runImport } from '../services/runImport.js';

const upload = multer({
  dest: tmpdir(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => {
    const allowed = ['.csv', '.xlsx'].includes(extname(file.originalname).toLowerCase());
    done(allowed ? null : new HttpError(400, 'Only .csv and .xlsx files are supported'), allowed);
  },
});

// Progress of the uploads running now, by the id the browser chose. Entries are removed when
// the upload ends, and the upload's own response carries the final result.
const running = new Map();
const isUploadId = (id) => typeof id === 'string' && /^[\w-]{8,64}$/.test(id);

export const uploadRouter = Router();

uploadRouter.get('/progress/:id', (req, res) => {
  if (!isUploadId(req.params.id)) throw new HttpError(400, 'Upload id is not valid');
  res.json({ progress: running.get(req.params.id) ?? null });
});

uploadRouter.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach a file in the "file" form field');
  const { uploadId } = req.query;
  const track = isUploadId(uploadId) && !running.has(uploadId);
  try {
    const summary = await runImport(req.file.path, extname(req.file.originalname).toLowerCase(), (progress) => {
      if (track) running.set(uploadId, progress);
    });
    res.json(summary);
  } finally {
    if (track) running.delete(uploadId);
    await unlink(req.file.path).catch(() => {});
  }
});
