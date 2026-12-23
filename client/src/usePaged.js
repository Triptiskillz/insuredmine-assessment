import { useEffect, useState } from 'react';
import { api } from './api.js';

// Loads a paginated endpoint. Pass null as the path to load nothing.
export function usePaged(path) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!path) return undefined;
    let active = true; // ignores a slow response that arrives after a newer request
    setState((previous) => ({ ...previous, loading: true, error: null }));
    api(path).then(
      (result) => active && setState({ result }),
      (error) => active && setState({ error: error.message }),
    );
    return () => { active = false; };
  }, [path]);
  return state;
}
