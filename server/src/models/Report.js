const mongoose = require('mongoose');

const CATEGORIES = ['asked_for_fee', 'fake_job', 'no_response', 'harassment', 'other'];

const reportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    companyKey: { type: String, required: true, index: true },
    companyName: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, enum: CATEGORIES, required: true },
    details: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);
// One report per user, company and category. The score counts every report for the company,
// so a single account can file up to five (one per category) and reach the 30-point cap.
reportSchema.index({ user: 1, companyKey: 1, category: 1 }, { unique: true });

module.exports = mongoose.model('Report', reportSchema);
module.exports.CATEGORIES = CATEGORIES;
