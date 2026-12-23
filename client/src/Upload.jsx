import { useState } from 'react';
import { uploadFile } from './api.js';
import { downloadCsv } from './downloadCsv.js';
import Icon from './Icon.jsx';
import UploadProgress from './UploadProgress.jsx';
import { validateFile } from './validate.js';

const fileSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

const rowCount = (count) => `${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`;
const summarise = ({ rowsAdded }) => (rowsAdded ? `${rowCount(rowsAdded)} added` : 'No new rows to add');

const download = (file, rows) => downloadCsv(file, [
  ['Row', 'Policy number', 'Reason'],
  ...rows.map((row) => [row.line, row.policyNumber, row.reasons.join('; ')]),
]);

function SkippedRows({ title, file, total, rows }) {
  if (!total) return null;
  return (
    <section className="card">
      <header className="list-head"><h2>{title}</h2><span className="tag">{rowCount(total)}</span></header>
      <ul className="skipped" tabIndex="0" aria-label={title}>
        {rows.map((row) => (
          <li key={row.line}>
            <strong>Row {row.line}</strong>
            <code>{row.policyNumber || 'No policy number'}</code>
            <span>{row.reasons.join('; ')}</span>
          </li>
        ))}
      </ul>
      <button className="secondary" onClick={() => download(file, rows)}>Download list</button>
      {total > rows.length && <p className="muted">Showing the first {rows.length.toLocaleString()}.</p>}
    </section>
  );
}

export default function Upload() {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState({});
  const { progress, error, result } = state;
  const busy = Boolean(progress);

  const choose = (next) => {
    if (!next || busy) return;
    const problem = validateFile(next);
    setFile(problem ? null : next);
    setState(problem ? { error: problem } : {});
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!file) {
      setState({ error: validateFile(null) });
      return;
    }
    setState({ progress: { stage: 'sending', done: 0, total: file.size } });
    try {
      setState({ result: await uploadFile(file, (next) => setState({ progress: next })) });
    } catch (e) {
      setState({ error: e.message });
    }
  };

  return (
    <>
      <form className="card stack" onSubmit={submit}>
        <label
          className={dragging ? 'drop dragging' : 'drop'}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]); }}
        >
          <Icon name={file ? 'file' : 'upload'} />
          <strong>{file ? file.name : 'Drop a file here or click to choose'}</strong>
          <span>{file ? `${fileSize(file.size)}. Click to choose another.` : 'CSV or XLSX, up to 20 MB'}</span>
          <input type="file" accept=".csv,.xlsx" disabled={busy} onChange={(e) => { choose(e.target.files[0]); e.target.value = ''; }} />
        </label>
        <button className="primary" disabled={busy}>{busy ? 'Importing…' : 'Import file'}</button>
        {busy && <UploadProgress progress={progress} />}
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <section className="card" role="status">
          <h2>{summarise(result)}</h2>
          <p className="muted">{result.rowsProcessed.toLocaleString()} rows checked. Records already saved were not changed.</p>
          <dl className="counts">
            {Object.entries(result.created).map(([name, count]) => (
              <div key={name}><dt>New {name}</dt><dd>{count.toLocaleString()}</dd></div>
            ))}
          </dl>
        </section>
      )}
      {result && (
        <>
          <SkippedRows title="Not added: missing or wrong data" file="rows-with-problems.csv" total={result.rowsInvalid} rows={result.invalidRows} />
          <SkippedRows title="Not added: duplicates" file="duplicate-rows.csv" total={result.rowsDuplicate} rows={result.duplicateRows} />
        </>
      )}
    </>
  );
}
