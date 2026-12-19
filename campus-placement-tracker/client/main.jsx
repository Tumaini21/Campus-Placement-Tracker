import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { StudentHome, Profile } from './student.jsx';
import { CoordinatorHome } from './coordinator.jsx';
import { Field, Icon, Notice, initials, request } from './ui.jsx';
import './style.css';

const tokenKey = 'campus-placement-token';

const getPage = () => location.hash.slice(1);
function usePage() {
  const [page, setPage] = useState(getPage);
  useEffect(() => {
    const update = () => setPage(getPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return page;
}

function Brand() {
  return <div className="brand"><span className="brand-icon"><Icon name="briefcase" size={22} /></span>
    <div>Placement Tracker<small>Campus careers</small></div></div>;
}

function Auth({ onSignIn, initialMessage }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState(initialMessage);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setBusy(true);
    try {
      const session = await request(signup ? '/auth/signup' : '/auth/login', { method: 'POST', data: fields });
      onSignIn(session);
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="auth-layout">
    <div className="auth-panel">
      <Brand />
      <div className="auth-heading"><p className="eyebrow">CAMPUS PLACEMENTS</p><h1>Find your next opportunity.</h1>
        <p>Check your eligibility, apply to campus drives, and follow your application from submission to decision.</p></div>
      <div className="auth-decoration" aria-hidden="true"><span /><span /><span /></div>
    </div>
    <main className="auth-main">
      <form className="auth-form" onSubmit={submit} key={signup}>
        <h2>{signup ? 'Create a student account' : 'Sign in to your portal'}</h2>
        <p>{signup ? 'Use your email to start exploring placement drives.' : 'Enter your student or coordinator credentials.'}</p>
        <Notice>{error}</Notice>
        {signup && <Field label="Full name"><input name="name" autoComplete="name" required minLength={2} maxLength={100} /></Field>}
        <Field label="Email address"><input name="email" type="email" autoComplete="username" required maxLength={254} /></Field>
        <Field label="Password" hint={signup && 'Use at least 12 characters.'}><input type="password" name="password"
          autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 12 : 1} maxLength={128} /></Field>
        <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}<Icon name="arrow" /></button>
        <button className="text-button" type="button" disabled={busy} onClick={() => { setSignup(!signup); setError(''); }}>
          {signup ? 'Already have an account? Sign in' : 'New student? Create an account'}
        </button>
      </form>
    </main>
  </div>;
}

function Shell({ user, page, onLogout, children }) {
  const coordinator = user.role === 'coordinator';
  const links = coordinator ? [
    ['drives', 'briefcase', 'Manage drives'],
  ] : [
    ['profile', 'user', 'Academic profile'],
    ['drives', 'grid', 'Explore drives'],
    ['applications', 'file', 'My applications'],
  ];
  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Workspace">
        <p className="nav-label">{coordinator ? 'Placement office' : 'Student workspace'}</p>
        {links.map(([key, icon, label], index) => <a key={key} href={'#' + key} aria-current={page === key ? 'page' : undefined}>
          {coordinator ? <Icon name={icon} /> : <span className="nav-step" aria-hidden="true">{index + 1}</span>}
          {label}</a>)}
      </nav>
      <div className="account">
        <span className="avatar">{initials(user.name)}</span>
        <div><strong>{user.name}</strong><small>{coordinator ? 'Coordinator' : 'Student'}</small></div>
        <button className="icon-button" title="Sign out" aria-label="Sign out" onClick={onLogout}><Icon name="logout" /></button>
      </div>
    </aside>
    <main className="workspace">
      <div className="topbar"><span>Campus careers <b>/</b> {links.find(([key]) => key === page)?.[2] ?? 'Drives'}</span>
        <span className="portal-tag"><span />{coordinator ? 'Coordinator portal' : 'Student portal'}</span>
      </div>
      <div className="content">{children}</div>
    </main>
  </div>;
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey));
  const [user, setUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');
  const [startupError, setStartupError] = useState('');
  const [retry, setRetry] = useState(0);
  const requestedPage = usePage();

  useEffect(() => {
    const expire = () => {
      sessionStorage.removeItem(tokenKey);
      setToken(null);
      setUser(null);
      setSessionMessage('Your session expired. Sign in again.');
    };
    window.addEventListener('placement:session-ended', expire);
    return () => window.removeEventListener('placement:session-ended', expire);
  }, []);

  useEffect(() => {
    if (!token || user) return;
    const controller = new AbortController();
    setStartupError('');
    request('/auth/me', { token, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setUser(result.user);
    }).catch((error) => {
      if (!controller.signal.aborted) setStartupError(error.message);
    });
    return () => controller.abort();
  }, [token, user, retry]);

  function signIn(session) {
    sessionStorage.setItem(tokenKey, session.token);
    setToken(session.token);
    setUser(session.user);
    setSessionMessage('');
    location.hash = session.user.role === 'coordinator' ? 'drives' : 'profile';
  }

  function signOut() {
    sessionStorage.removeItem(tokenKey);
    setToken(null);
    setUser(null);
    setSessionMessage('');
  }

  if (!token) return <Auth onSignIn={signIn} initialMessage={sessionMessage} />;
  if (!user) return <main className="boot"><Notice>{startupError}</Notice>{startupError ?
    <><button className="button primary" onClick={() => setRetry(retry + 1)}>Retry</button>
      <button className="button secondary" onClick={signOut}>Sign out</button></> : <p role="status">Opening your portal…</p>}</main>;

  const coordinator = user.role === 'coordinator';
  const page = coordinator ? 'drives' : ['drives', 'applications'].includes(requestedPage) ? requestedPage : 'profile';
  return <Shell user={user} page={page} onLogout={signOut}>
    {coordinator ? <CoordinatorHome token={token} /> : page === 'profile' ?
      <Profile user={user} token={token} onSave={setUser} /> :
      <StudentHome key={user.id + ':' + page} user={user} token={token} applicationsOnly={page === 'applications'} />}
  </Shell>;
}

createRoot(document.getElementById('root')).render(<App />);
