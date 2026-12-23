import { useState } from 'react';
import SearchResults from './SearchResults.jsx';
import UserList from './UserList.jsx';
import Field from './Field.jsx';
import { validateUsername } from './validate.js';

// Shows every user with their policies, or the matching policies once a name is searched.
export default function Policies() {
  const [text, setText] = useState('');
  const [username, setUsername] = useState('');

  const [error, setError] = useState(null);

  const change = (value) => {
    setError(null);
    setText(value);
    if (!value.trim()) setUsername('');
  };

  const submit = (event) => {
    event.preventDefault();
    const problem = validateUsername(text);
    setError(problem);
    if (!problem) setUsername(text.trim());
  };

  return (
    <>
      <form className="card" role="search" noValidate onSubmit={submit}>
        <Field className="wide" label="Username" error={error}>
          <input value={text} onChange={(e) => change(e.target.value)} placeholder="Full or partial name" />
        </Field>
        <button className="primary">Search</button>
        {username && <button type="button" className="secondary" onClick={() => change('')}>Show all users</button>}
      </form>
      {/* The key starts each new search on page 1. */}
      {username ? <SearchResults key={username} username={username} /> : <UserList />}
    </>
  );
}
