import { Router } from 'express';
import { parsePaging, parseSearch } from '../lib/query.js';
import { aggregateByUser, searchPolicies } from '../services/policies.js';

export const policiesRouter = Router();

policiesRouter.get('/search', async (req, res) => {
  const { username, paging } = parseSearch(req.query);
  res.json(await searchPolicies(username, paging));
});

policiesRouter.get('/aggregate', async (req, res) => {
  res.json(await aggregateByUser(parsePaging(req.query)));
});
