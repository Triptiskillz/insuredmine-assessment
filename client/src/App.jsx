import { useState } from 'react';
import CpuStatus from './CpuStatus.jsx';
import Dashboard from './Dashboard.jsx';
import Icon from './Icon.jsx';
import Messages from './Messages.jsx';
import Policies from './Policies.jsx';
import Upload from './Upload.jsx';

const PAGES = [
  { name: 'Dashboard', icon: 'chart', title: 'Dashboard', Page: Dashboard },
  { name: 'Upload', icon: 'upload', title: 'Upload policy data', Page: Upload },
  { name: 'Policies', icon: 'users', title: 'Users and policies', Page: Policies },
  { name: 'Messages', icon: 'message', title: 'Scheduled messages', Page: Messages },
];

export default function App() {
  const [current, setCurrent] = useState(PAGES[0]);
  const { Page, title } = current;
  return (
    <div className="shell">
      <aside>
        <p className="brand"><Icon name="shield" />Policy Manager</p>
        <nav aria-label="Main">
          {PAGES.map((page) => (
            <button key={page.name} aria-current={page === current ? 'page' : undefined} onClick={() => setCurrent(page)}>
              <Icon name={page.icon} />{page.name}
            </button>
          ))}
        </nav>
        <CpuStatus />
      </aside>
      <main>
        <h1>{title}</h1>
        <Page />
      </main>
    </div>
  );
}
