import Link from 'next/link';
export default function NotFound() {
  return <div className="land"><div className="card" style={{ marginTop: 60, textAlign: 'center' }}><h1 className="page-title">Page not found</h1><p className="page-sub">That page does not exist.</p><Link className="btn" href="/dashboard">Go to dashboard</Link></div></div>;
}
