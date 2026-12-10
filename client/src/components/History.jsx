export default function History({ history, onOpen, onDelete, onPage }) {
  const pages = Math.max(1, Math.ceil(history.total / history.limit));
  return (
    <section className="card">
      <h2>Your past checks</h2>
      {history.items.length === 0 ? (
        <p className="muted">Nothing yet. Run your first check.</p>
      ) : (
        <table className="history">
          <thead>
            <tr><th>Company</th><th>Role</th><th>Score</th><th>When</th><th /></tr>
          </thead>
          <tbody>
            {history.items.map((c) => (
              <tr key={c._id}>
                <td>{c.company || <span className="muted">not given</span>}</td>
                <td>{c.role || <span className="muted">-</span>}</td>
                <td><span className={`pill ${c.level}`}>{c.score}</span></td>
                <td>{new Date(c.createdAt).toLocaleString()}</td>
                <td className="actions">
                  <button onClick={() => onOpen(c._id)}>Open</button>
                  <button className="danger" onClick={() => onDelete(c._id)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="pager">
        <button disabled={history.page <= 1} onClick={() => onPage(history.page - 1)}>Previous</button>
        <span>Page {history.page} of {pages} ({history.total} total)</span>
        <button disabled={history.page >= pages} onClick={() => onPage(history.page + 1)}>Next</button>
      </div>
    </section>
  );
}
