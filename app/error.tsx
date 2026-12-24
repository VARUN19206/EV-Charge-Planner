'use client';
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <div className="land"><div className="card" style={{ marginTop: 60, textAlign: 'center' }}><h1 className="page-title">Something went wrong</h1><p className="page-sub">{error.message || 'Unexpected error.'}</p><button className="btn" onClick={reset}>Try again</button></div></div>;
}
