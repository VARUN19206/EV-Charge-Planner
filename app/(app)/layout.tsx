import Sidebar from '../../components/Sidebar';
import Topbar from '../../components/Topbar';
import AuthGuard from '../../components/AuthGuard';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <div className="shell">
        <Sidebar />
        <main className="main">
          <Topbar />
          {children}
        </main>
      </div>
    </AuthGuard>
  );
}
