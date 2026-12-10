import { useState } from 'react';
import { api } from '../api.js';

const EMPTY = { text: '', company: '', role: '', website: '', contactEmail: '', stipend: '' };

export default function CheckForm({ onResult, onError }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        text: form.text,
        company: form.company || undefined,
        role: form.role || undefined,
        website: form.website || undefined,
        contactEmail: form.contactEmail || undefined,
        stipend: form.stipend === '' ? undefined : Number(form.stipend),
      };
      onResult(await api.createCheck(payload));
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="check-form">
      <label>
        Posting text <span className="req">required</span>
        <textarea
          name="text"
          value={form.text}
          onChange={change}
          required
          minLength={20}
          maxLength={8000}
          rows={8}
          placeholder="Paste the full message or job description here, including any payment or contact instructions."
        />
        <small>{form.text.length}/8000 characters. At least 20 needed.</small>
      </label>
      <div className="row">
        <label>
          Company name
          <input name="company" value={form.company} onChange={change} maxLength={120} placeholder="Optional, helps find reports" />
        </label>
        <label>
          Role
          <input name="role" value={form.role} onChange={change} maxLength={120} placeholder="Backend intern" />
        </label>
      </div>
      <div className="row">
        <label>
          Company website
          <input name="website" value={form.website} onChange={change} maxLength={200} placeholder="https://example.com" />
        </label>
        <label>
          Contact email
          <input name="contactEmail" type="email" value={form.contactEmail} onChange={change} maxLength={200} placeholder="hr@example.com" />
        </label>
      </div>
      <label>
        Monthly stipend (INR)
        <input name="stipend" type="number" min="0" value={form.stipend} onChange={change} placeholder="30000" />
      </label>
      <button className="primary" disabled={busy}>{busy ? 'Checking...' : 'Check this posting'}</button>
    </form>
  );
}
