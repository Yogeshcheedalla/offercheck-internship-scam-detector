import { useState } from 'react';
import { api } from '../api.js';

export default function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = mode === 'register' ? form : { email: form.email, password: form.password };
      const res = mode === 'register' ? await api.register(body) : await api.login(body);
      onDone(res.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card auth" onSubmit={submit}>
      <div className="tabs">
        <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
        <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Create account</button>
      </div>
      {mode === 'register' && (
        <label>
          Name
          <input name="name" value={form.name} onChange={change} required maxLength={80} autoComplete="name" />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" value={form.email} onChange={change} required autoComplete="email" />
      </label>
      <label>
        Password
        <input name="password" type="password" value={form.password} onChange={change} required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
        {mode === 'register' && <small>At least 8 characters.</small>}
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait...' : mode === 'register' ? 'Create account' : 'Log in'}</button>
    </form>
  );
}
