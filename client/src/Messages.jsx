import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Field from './Field.jsx';
import Icon from './Icon.jsx';
import { MAX_MESSAGE_LENGTH, today, validateMessage } from './validate.js';

const EMPTY = { message: '', day: '', time: '' };
const LIST_LIMIT = 50; // the API returns up to this many of each

const formatTime = (value, timeZone) =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone });

function Actions({ message, onInsert, onCancel }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setBusy(true);
    await action();
    setBusy(false);
    setAsking(false);
  };
  return (
    <div className="actions" role="group" aria-label={`Actions for: ${message}`}>
      {asking ? (
        <>
          <button key="confirm" className="danger" autoFocus disabled={busy} onClick={() => run(onCancel)}>Yes, cancel it</button>
          <button className="secondary" disabled={busy} onClick={() => setAsking(false)}>Keep it</button>
        </>
      ) : (
        <>
          <button key="insert" className="primary" disabled={busy} onClick={() => run(onInsert)}>Insert now</button>
          <button className="secondary" disabled={busy} onClick={() => setAsking(true)}>Cancel</button>
        </>
      )}
    </div>
  );
}

function MessageList({ title, icon, items, empty, describe, actions }) {
  return (
    <section className="card">
      <header className="list-head">
        <h2>{title}</h2>
        <span className="tag">{items.length}{items.length === LIST_LIMIT && '+'}</span>
      </header>
      {items.length === 0 ? <p className="empty">{empty}</p> : (
        <ul className="messages">
          {items.map((item) => (
            <li key={item._id}>
              <span className="avatar"><Icon name={icon} /></span>
              <div className="message-text"><p>{item.message}</p><small>{describe(item)}</small>{actions?.(item)}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Messages() {
  const [form, setForm] = useState(EMPTY);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api('/messages').then(
    (next) => { setData(next); setLoadError(null); },
    (error) => setLoadError(error.message),
  ), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    setNotice(null);
    const problems = validateMessage(form, data?.timezone);
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      const saved = await api('/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      setForm(EMPTY);
      setNotice({ text: `Message scheduled for ${formatTime(saved.scheduledFor, saved.timezone)}` });
      load();
    } catch (error) {
      if (error.fields) setErrors(error.fields);
      else setNotice({ text: error.message, failed: true });
    } finally {
      setBusy(false);
    }
  };

  const change = async (path, method, success) => {
    try {
      await api(`/messages/${path}`, { method });
      setNotice({ text: success });
    } catch (error) {
      setNotice({ text: error.message, failed: true });
    }
    await load();
  };
  const actions = (item) => (
    <Actions
      message={item.message}
      onInsert={() => change(`${item._id}/insert`, 'POST', 'Message inserted')}
      onCancel={() => change(item._id, 'DELETE', 'Message cancelled')}
    />
  );

  const field = (name) => ({
    value: form[name],
    onChange: (e) => {
      setForm({ ...form, [name]: e.target.value });
      setErrors({ ...errors, [name]: undefined });
    },
  });
  const at = (value) => formatTime(value, data.timezone);
  return (
    <>
      <form className="card" noValidate onSubmit={submit}>
        <Field className="full" label="Message" error={errors.message} hint={`${form.message.trim().length} of ${MAX_MESSAGE_LENGTH} characters`}>
          <textarea rows="3" placeholder="What should be saved?" {...field('message')} />
        </Field>
        <Field className="half" label="Day" error={errors.day}>
          <input type="date" min={data ? today(data.timezone) : undefined} {...field('day')} />
        </Field>
        <Field className="half" label="Time" error={errors.time}>
          <input type="time" {...field('time')} />
        </Field>
        <button className="primary" disabled={busy}>{busy ? 'Scheduling…' : 'Schedule message'}</button>
        {data && <p className="muted full">Times are in {data.timezone}.</p>}
      </form>
      {notice && <p className={notice.failed ? 'error' : 'success'} role={notice.failed ? 'alert' : 'status'}>{notice.text}</p>}
      {loadError && <p className="error" role="alert">{loadError}</p>}
      {!data && !loadError && <p className="empty">Loading…</p>}
      {data && (
        <div className="columns">
          <MessageList
            title="Waiting" icon="message" items={data.pending} empty="No messages waiting."
            describe={(m) => `Due ${at(m.scheduledFor)}`} actions={actions}
          />
          <MessageList
            title="Inserted" icon="check" items={data.inserted} empty="No messages inserted yet."
            describe={(m) => `Inserted ${at(m.insertedAt)}`}
          />
        </div>
      )}
    </>
  );
}
