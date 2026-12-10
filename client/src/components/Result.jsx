const LEVEL_TEXT = {
  low: 'Low risk',
  medium: 'Medium risk',
  high: 'High risk',
};

export default function Result({ result, onReport }) {
  if (!result) return null;
  return (
    <div className="result">
      <div className={`score ${result.level}`}>
        <span className="number">{result.score}</span>
        <span className="outof">/100 risk score</span>
        <strong>{LEVEL_TEXT[result.level]}</strong>
        <p>{result.verdict}</p>
      </div>
      {result.company && (
        <p className="muted">
          {result.company}
          {result.role ? ` - ${result.role}` : ''}
          <button className="link" onClick={onReport}>Report this company</button>
        </p>
      )}
      {result.flags.length === 0 ? (
        <p className="ok">No scam signals matched. Still verify the company on its official site and LinkedIn before sharing documents.</p>
      ) : (
        <ol className="flags">
          {result.flags.map((f) => (
            <li key={f.id}>
              <div className="flag-head">
                <strong>{f.title}</strong>
                <span className="weight">+{f.weight}</span>
              </div>
              <p>{f.explain}</p>
              <p className="evidence">Matched: <code>{f.evidence}</code></p>
              <p className="advice">{f.advice}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
