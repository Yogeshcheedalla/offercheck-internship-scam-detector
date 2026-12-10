import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Auth from './components/Auth.jsx';
import CheckForm from './components/CheckForm.jsx';
import Result from './components/Result.jsx';
import History from './components/History.jsx';
import ReportDialog from './components/ReportDialog.jsx';

export default function App() {
  const [token, setTokenState] = useState(getToken());
  const [tab, setTab] = useState('check'); // check | history
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState({ items: [], total: 0, page: 1 });
  const [error, setError] = useState('');
  const [reportFor, setReportFor] = useState(null);

  const logout = () => {
    setToken(null);
    setTokenState(null);
    setResult(null);
  };

  const loadHistory = async (page = 1) => {
    try {
      setHistory(await api.listChecks(page));
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (token && tab === 'history') loadHistory(1);
  }, [token, tab]);

  if (!token) {
    return (
      <div className="page narrow">
        <header className="brand">
          <h1>OfferCheck</h1>
          <p className="tagline">Check an internship posting for scam signals before you send your resume.</p>
        </header>
        <Auth
          onDone={(t) => {
            setToken(t);
            setTokenState(t);
          }}
        />
      </div>
    );
  }

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <h1>OfferCheck</h1>
          <p className="tagline">Rule-based scam check for internship and job postings</p>
        </div>
        <nav>
          <button className={tab === 'check' ? 'active' : ''} onClick={() => setTab('check')}>New check</button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>History</button>
          <button onClick={logout}>Log out</button>
        </nav>
      </header>

      {error && (
        <div className="alert" role="alert">
          {error}
          <button className="link" onClick={() => setError('')}>dismiss</button>
        </div>
      )}

      {tab === 'check' && (
        <main className="grid">
          <section className="card">
            <h2>Paste the posting</h2>
            <CheckForm
              onResult={(r) => {
                setResult(r);
                setError('');
              }}
              onError={setError}
            />
          </section>
          <section className="card">
            <h2>Result</h2>
            {result ? (
              <Result result={result} onReport={() => setReportFor(result.company)} />
            ) : (
              <p className="muted">Your score and every reason behind it will appear here.</p>
            )}
          </section>
        </main>
      )}

      {tab === 'history' && (
        <History
          history={history}
          onOpen={async (id) => {
            try {
              const full = await api.getCheck(id);
              setResult(full);
              setTab('check');
            } catch (e) {
              setError(e.message);
            }
          }}
          onDelete={async (id) => {
            try {
              await api.deleteCheck(id);
              loadHistory(history.page);
            } catch (e) {
              setError(e.message);
            }
          }}
          onPage={loadHistory}
        />
      )}

      {reportFor !== null && (
        <ReportDialog
          company={reportFor}
          onClose={() => setReportFor(null)}
          onDone={(msg) => {
            setReportFor(null);
            setError('');
            alert(msg);
          }}
        />
      )}
    </div>
  );
}
