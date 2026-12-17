import Sidebar from '../../components/Sidebar';
import { BellIcon } from '../../components/Icons';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <Sidebar />
      <main className="main">
        <div className="topbar">
          <BellIcon style={{ width: 20, height: 20, color: '#5b6785' }} />
          <div className="user"><span className="avatar">V</span>Varun</div>
        </div>
        {children}
      </main>
    </div>
  );
}
