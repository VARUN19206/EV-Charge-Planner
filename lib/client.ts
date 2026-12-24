// Small fetch helper used by every page: never throws, always returns a readable error.
export type Res<T> = { ok: true; data: T } | { ok: false; error: string };
export async function postJSON<T>(url: string, body: unknown): Promise<Res<T>> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, error: (j && j.error) || `Server returned ${r.status}.` };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, error: 'Could not reach the server. Check your connection and try again.' };
  }
}
