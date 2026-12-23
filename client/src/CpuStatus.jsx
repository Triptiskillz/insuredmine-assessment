import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function CpuStatus() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    let timer;
    let active = true;
    const poll = async () => {
      const next = await api('/system/cpu').catch(() => null);
      if (!active) return;
      setStatus(next);
      timer = setTimeout(poll, 2000);
    };
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, []);

  const high = !status || status.cpu >= status.threshold;
  return (
    <div className={high ? 'cpu high' : 'cpu'}>
      <p className="cpu-state">{!status ? 'Server unavailable' : high ? 'High CPU usage' : 'Server online'}</p>
      {status && (
        <dl>
          <div><dt>CPU</dt><dd>{status.cpu ?? '–'}%</dd></div>
          <div><dt>Restart limit</dt><dd>{status.threshold}%</dd></div>
          <div><dt>Restarts</dt><dd>{status.restarts}</dd></div>
        </dl>
      )}
    </div>
  );
}
