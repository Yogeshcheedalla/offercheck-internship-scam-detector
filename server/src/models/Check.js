const mongoose = require('mongoose');

const flagSchema = new mongoose.Schema(
  { id: String, title: String, weight: Number, evidence: String, explain: String, advice: String },
  { _id: false }
);

const checkSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    company: { type: String, trim: true, maxlength: 120 },
    role: { type: String, trim: true, maxlength: 120 },
    website: { type: String, trim: true, maxlength: 200 },
    contactEmail: { type: String, trim: true, maxlength: 200 },
    stipend: { type: Number, min: 0 },
    text: { type: String, required: true, maxlength: 8000 },
    score: { type: Number, min: 0, max: 100, required: true },
    level: { type: String, enum: ['low', 'medium', 'high'], required: true },
    verdict: { type: String, required: true },
    flags: [flagSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Check', checkSchema);
