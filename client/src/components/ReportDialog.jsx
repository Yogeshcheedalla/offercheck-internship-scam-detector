import { useState } from 'react';
import { api } from '../api.js';

const CATEGORIES = [
  ['asked_for_fee', 'Asked me to pay a fee'],
  ['fake_job', 'The job or internship was fake'],
  ['no_response', 'Never responded after collecting my details'],
  ['harassment', 'Inappropriate or harassing behaviour'],
  ['other', 'Something else'],
];

export default function ReportDialog({ company, onClose, onDone }) {
  const [form, setForm] = useState({ category: 'asked_for_fee', details: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.report({ company, category: form.category, details: form.details || undefined });
      onDone(`Thanks. Your report about ${company} is saved. Future checks will show it.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal card" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>Report {company}</h2>
        <p className="muted">Reports are counted per company. Your name and the details are never shown to other users.</p>
        {CATEGORIES.map(([value, label]) => (
          <label key={value} className="radio">
            <input type="radio" name="category" value={value} checked={form.category === value} onChange={() => setForm({ ...form, category: value })} />
            {label}
          </label>
        ))}
        <label>
          What happened (optional, max 1000 characters)
          <textarea rows={3} maxLength={1000} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Saving...' : 'Submit report'}</button>
        </div>
      </form>
    </div>
  );
}
