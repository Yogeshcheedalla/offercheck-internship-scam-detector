const express = require('express');
const { z } = require('zod');
const Report = require('../models/Report');
const { CATEGORIES } = require('../models/Report');
const auth = require('../middleware/auth');
const { normalizeCompany } = require('../engine/rules');

const router = express.Router();
router.use(auth);

const reportSchema = z
  .object({
    company: z.string().trim().min(2, 'Company name is required').max(120),
    category: z.enum(CATEGORIES),
    details: z.string().trim().max(1000).optional(),
  })
  .strict();

router.post('/', async (req, res, next) => {
  try {
    const data = reportSchema.parse(req.body);
    const companyKey = normalizeCompany(data.company);
    if (!companyKey) return res.status(400).json({ error: 'Company name is not usable' });
    const report = await Report.create({
      user: req.userId,
      companyKey,
      companyName: data.company,
      category: data.category,
      details: data.details,
    });
    res.status(201).json({ id: report.id, company: report.companyName, category: report.category });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'You already reported this company for that reason' });
    next(err);
  }
});

// Public-facing summary: counts only, never who reported or the free-text details.
router.get('/summary', async (req, res, next) => {
  try {
    const key = normalizeCompany(req.query.company);
    if (!key) return res.status(400).json({ error: 'company query is required' });
    const rows = await Report.aggregate([
      { $match: { companyKey: key } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);
    const byCategory = Object.fromEntries(rows.map((r) => [r._id, r.count]));
    res.json({ company: req.query.company, total: rows.reduce((s, r) => s + r.count, 0), byCategory });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
