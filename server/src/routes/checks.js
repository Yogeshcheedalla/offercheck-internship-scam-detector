const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Check = require('../models/Check');
const Report = require('../models/Report');
const auth = require('../middleware/auth');
const { evaluate, normalizeCompany } = require('../engine/rules');

const router = express.Router();
router.use(auth);

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .or(z.literal('').transform(() => undefined));

const checkSchema = z
  .object({
    text: z.string().trim().min(20, 'Paste at least a few lines of the posting').max(8000),
    company: optionalText(120),
    role: optionalText(120),
    website: optionalText(200),
    contactEmail: z
      .string()
      .trim()
      .email('Enter a valid email')
      .max(200)
      .optional()
      .or(z.literal('').transform(() => undefined)),
    stipend: z.number().min(0, 'Stipend cannot be negative').max(10000000).optional(),
  })
  .strict();

router.post('/', async (req, res, next) => {
  try {
    const data = checkSchema.parse(req.body);
    const reportCount = data.company ? await Report.countDocuments({ companyKey: normalizeCompany(data.company) }) : 0;
    const result = evaluate({ ...data, reportCount });
    const saved = await Check.create({ ...data, ...result, user: req.userId });
    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

// Newest first, with simple paging: ?page=1&limit=10
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = { user: req.userId };
    const [items, total] = await Promise.all([
      Check.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-text'),
      Check.countDocuments(filter),
    ]);
    res.json({ items, page, limit, total });
  } catch (err) {
    next(err);
  }
});

function requireValidId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
  return next();
}

router.get('/:id', requireValidId, async (req, res, next) => {
  try {
    const item = await Check.findOne({ _id: req.params.id, user: req.userId });
    if (!item) return res.status(404).json({ error: 'Check not found' });
    res.json(item);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireValidId, async (req, res, next) => {
  try {
    const item = await Check.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!item) return res.status(404).json({ error: 'Check not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
