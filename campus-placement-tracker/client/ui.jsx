import { useCallback, useEffect, useState } from 'react';

const paths = {
  briefcase: 'M8 6V4h8v2 M3 7h18v13H3z M3 12a29 29 0 0 0 18 0 M10 13h4',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  file: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  logout: 'M10 3H4v18h6 M9 12h12 M17 8l4 4-4 4',
  arrow: 'M4 12h15 M14 7l5 5-5 5',
  search: 'M15 15l5 5 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  calendar: 'M4 6h16v15H4z M8 3v6 M16 3v6 M4 11h16',
  check: 'M4 12l5 5L20 6',
  trend: 'M4 17l6-6 4 4 6-8 M14 7h6v6',
  plus: 'M12 5v14 M5 12h14',
  clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  close: 'M6 6l12 12 M18 6 6 18',
  bookmark: 'M6 4h12v16l-6-4-6 4z',
  refresh: 'M20 7v5h-5 M20 12a8 8 0 1 0-2 5.3',
};

export function Icon({ name, size = 19 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export async function request(path, { token, data, method = 'GET', signal } = {}) {
  const res = await fetch('/api' + path, {
    method, signal,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(data !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (res.status === 204) return {};
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) window.dispatchEvent(new Event('placement:session-ended'));
    throw new Error(result.message ?? 'The server could not complete the request.');
  }
  return result;
}

export function useResource(url, token) {
  const [result, setResult] = useState({ data: null, error: '', loading: true });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((old) => old + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setResult((old) => ({ ...old, error: '', loading: true }));
    request(url, { token, signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ data, error: '', loading: false });
    }).catch((error) => {
      if (!controller.signal.aborted) setResult({ data: null, error: error.message, loading: false });
    });
    return () => controller.abort();
  }, [url, token, revision]);
  return { ...result, reload };
}

export function Notice({ children, kind = 'error' }) {
  return children ? <div role={kind === 'error' ? 'alert' : 'status'} className={'notice ' + kind}>{children}</div> : null;
}

export function ResourceMessage({ resource }) {
  if (resource.error) return <><Notice>{resource.error}</Notice><button className="button secondary" onClick={resource.reload}>Retry</button></>;
  if (resource.loading && !resource.data) return <div className="empty" role="status">Loading…</div>;
  return null;
}

export function Empty({ title, children }) {
  return <div className="empty"><Icon name="file" size={25} /><strong>{title}</strong><p>{children}</p></div>;
}

export function Badge({ value, tone = value }) {
  const label = { open: 'Open', closed: 'Closed', expired: 'Expired', draft: 'Draft' };
  return <span className={'badge ' + tone.toLowerCase().replaceAll(' ', '-')}><span />{label[value] ?? value}</span>;
}

export function Field({ label, children, hint }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export const formatDate = (date) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
export const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

export function Stat({ name, value, subtitle, icon, tone }) {
  return <article className="stat">
    <span className={'tile-icon ' + tone}><Icon name={icon} /></span>
    <div><p>{name}</p><strong>{value}</strong><small>{subtitle}</small></div>
  </article>;
}
