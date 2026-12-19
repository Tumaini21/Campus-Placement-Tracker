import { useEffect, useState } from 'react';
import { departments } from '../server/domain.js';
import { Badge, Empty, Field, Icon, Notice, ResourceMessage, Stat, formatDate, initials, request, useResource } from './ui.jsx';

const stageOrder = ['Applied', 'Shortlisted', 'Interview', 'Selected'];

function readSavedDrives(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function ApplicationProgress({ application }) {
  const current = stageOrder.indexOf(application.stage);
  return <div className="application-progress">
    {current >= 0 && <ol className="application-stages" aria-label="Application progress">
      {stageOrder.map((stage, index) =>
        <li key={stage} aria-current={index === current ? 'step' : undefined} data-complete={index < current}>
          <span className="stage-marker" aria-hidden="true" />{stage}
        </li>)}
    </ol>}
    {application.updatedAt &&
      <p className="updated-at">Last updated {formatDate(application.updatedAt)}</p>}
  </div>;
}

function DriveCard({ drive, onApply, applying, actionsLocked, showProgress, saved, onSave }) {
  const { application, eligibilityIssues } = drive;
  const canApply = drive.phase === 'open' && eligibilityIssues.length === 0 && !application;
  return <article className="drive-card">
    <div className="drive-top">
      <span className="company-icon">{initials(drive.company)}</span>
      <div className="drive-actions">
        <Badge value={application?.stage ?? drive.phase} />
        {onSave && <button type="button" className="bookmark-button"
          aria-pressed={saved} aria-label={'Save drive: ' + drive.title}
          title={saved ? 'Remove saved drive' : 'Save drive'} onClick={() => onSave(drive._id)}>
          <Icon name="bookmark" size={17} />
        </button>}
      </div>
    </div>
    <div className="drive-title"><p>{drive.company}</p><h3>{drive.title}</h3></div>
    <div className="drive-meta"><span><Icon name="pin" size={15} />{drive.location}</span><span>{drive.employmentType}</span></div>
    <p className="drive-description">{drive.description}</p>
    <dl className="drive-details">
      <div><dt>Compensation</dt><dd>{drive.compensation}</dd></div>
      <div><dt>Minimum CGPA</dt><dd>{drive.minCgpa.toFixed(1)}</dd></div>
      <div><dt>Graduation year</dt><dd>{drive.graduationYear}</dd></div>
      <div><dt>Active backlogs</dt><dd>{drive.maxBacklogs} max</dd></div>
      <div className="detail-wide"><dt>Departments</dt><dd>{drive.departments.join(', ')}</dd></div>
    </dl>
    {showProgress && application && <ApplicationProgress application={application} />}
    {application?.note && <p className="status-note"><strong>Coordinator note</strong> {application.note}</p>}
    {!application && drive.phase === 'open' && eligibilityIssues.length > 0 && <ul className="eligibility-issues">
      {eligibilityIssues.map((issue) => <li key={issue}>{issue}</li>)}
    </ul>}
    <div className="drive-bottom">
      <span><Icon name="calendar" size={15} />{application ? 'Applied ' + formatDate(application.appliedAt) : 'Deadline ' + formatDate(drive.deadline)}</span>
      {canApply && <button className="button primary compact" onClick={() => onApply(drive._id)} disabled={actionsLocked}>
        {applying ? 'Applying…' : 'Apply'}<Icon name="arrow" size={15} /></button>}
      {!application && drive.phase === 'open' && !canApply && <a className="text-button compact" href="#profile">View profile</a>}
    </div>
  </article>;
}

export function StudentHome({ user, token, applicationsOnly }) {
  const resource = useResource(applicationsOnly ? '/student/applications' : '/student/drives', token);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(applicationsOnly ? 'all' : 'open');
  const savedKey = 'placement-saved-drives:' + user.id;
  const [savedIds, setSavedIds] = useState(() => readSavedDrives(savedKey));
  useEffect(() => {
    if (applicationsOnly) return;
    try {
      localStorage.setItem(savedKey, JSON.stringify(savedIds));
    } catch {
      // Keep the shortlist usable while this page is open if storage is unavailable.
    }
  }, [applicationsOnly, savedKey, savedIds]);

  function toggleSaved(driveId) {
    setSavedIds((ids) => ids.includes(driveId) ? ids.filter((id) => id !== driveId) : [...ids, driveId]);
  }
  const [pending, setPending] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const drives = resource.data?.drives ?? [];
  const open = drives.filter((drive) => drive.phase === 'open');
  const eligible = open.filter((drive) => drive.eligibilityIssues.length === 0 && !drive.application);
  const applied = drives.filter((drive) => drive.application);
  const savedCount = drives.filter((drive) => savedIds.includes(drive._id)).length;
  const query = search.trim().toLowerCase();
  const shown = drives.filter((drive) => {
    const text = [drive.company, drive.title, drive.location].join(' ').toLowerCase();
    if (!text.includes(query)) return false;
    if (filter === 'all') return true;
    if (filter === 'saved') return savedIds.includes(drive._id);
    if (filter === 'eligible') return eligible.includes(drive);
    return applicationsOnly ? drive.application?.stage === filter : drive.phase === filter;
  });

  async function apply(driveId) {
    setPending(driveId);
    setError('');
    setNote('');
    try {
      const result = await request('/student/drives/' + driveId + '/applications', { token, method: 'POST' });
      setNote(result.message);
      resource.reload();
    } catch (issue) {
      setError(issue.message);
      resource.reload();
    } finally {
      setPending('');
    }
  }

  return <>
    <div className="page-heading student-heading">
      <div><h1>{applicationsOnly ? 'My applications' : 'Explore drives'}</h1>
        <p>{applicationsOnly ? 'Track your application stages and read updates from the placement office.' :
          'Check your eligibility and save drives you want to revisit.'}</p></div>
      {applicationsOnly && <button type="button" className="button secondary compact" onClick={resource.reload}
        disabled={resource.loading}><Icon name="refresh" size={16} />{resource.loading ? 'Refreshing…' : 'Refresh status'}</button>}
    </div>
    {!applicationsOnly && <div className="stat-grid">
      <Stat name="Open drives" value={resource.data ? open.length : '—'} subtitle="Accepting applications" icon="briefcase" tone="mint" />
      <Stat name="Eligible drives" value={resource.data ? eligible.length : '—'} subtitle="Ready for you to apply" icon="check" tone="gold" />
      <Stat name="Saved drives" value={resource.data ? savedCount : '—'} subtitle="Saved in this browser" icon="bookmark" tone="lavender" />
    </div>}
    {!applicationsOnly && !user.profile && <Notice kind="info">Complete your <a href="#profile">academic profile</a> to check eligibility.</Notice>}
    <section className="records">
      <div className="section-title"><div><h2>{applicationsOnly ? 'Application history' : 'Placement drives'}</h2>
        {resource.data && <p aria-live="polite">{applicationsOnly ?
          (query || filter !== 'all' ? shown.length + ' of ' + applied.length + ' applications' : applied.length + ' submitted') :
          shown.length + (shown.length === 1 ? ' drive' : ' drives')}</p>}</div>
        <div className="filters"><label className="search"><Icon name="search" /><input
          aria-label={applicationsOnly ? 'Search applications' : 'Search drives'} type="search"
          placeholder="Search company or role" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <select aria-label={applicationsOnly ? 'Application stage' : 'Drive status'} value={filter} onChange={(event) => setFilter(event.target.value)}>
            {applicationsOnly ? ['all', 'Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'].map((stage) =>
              <option key={stage} value={stage}>{stage === 'all' ? 'All stages' : stage}</option>) : <>
              <option value="open">Open drives</option><option value="eligible">Eligible for me</option>
              <option value="saved">Saved drives</option><option value="all">All drives</option>
              <option value="closed">Closed</option><option value="expired">Expired</option></>}
          </select></div>
      </div>
      <Notice kind="success">{note}</Notice><Notice>{error}</Notice><ResourceMessage resource={resource} />
      {resource.data && (shown.length ? <div className="drive-grid">{shown.map((drive) =>
        <DriveCard key={drive._id} drive={drive} onApply={apply} applying={pending === drive._id}
          actionsLocked={Boolean(pending) || resource.loading} showProgress={applicationsOnly}
          saved={savedIds.includes(drive._id)} onSave={applicationsOnly ? undefined : toggleSaved} />)}</div> :
        <Empty title={filter === 'saved' && !query ? 'No saved drives yet' : applicationsOnly ? 'No matching applications' : 'No matching drives'}>
          {filter === 'saved' && !query ? 'Use the bookmark button on a drive to save it here.' :
            query || filter !== (applicationsOnly ? 'all' : 'open') ? 'Change your search or filters.' :
            applicationsOnly ? 'Your submitted applications will appear here.' : 'Published drives accepting applications will appear here.'}
        </Empty>)}
    </section>
  </>;
}

export function Profile({ user, token, onSave }) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const profile = user.profile;

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = { department: form.get('department'), graduationYear: Number(form.get('graduationYear')),
      cgpa: Number(form.get('cgpa')), backlogs: Number(form.get('backlogs')) };
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await request('/student/profile', { token, method: 'PUT', data });
      onSave(result.user);
      setNotice('Academic profile saved.');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="page-heading student-heading"><div><h1>Academic profile</h1>
      <p>Keep these details up to date so the placement office can check which drives you qualify for.</p></div></div>
    <div className="profile-workspace">
    <form className="form-panel profile-form" onSubmit={save}>
      <div className="form-heading"><span className="avatar">{initials(user.name)}</span><div><h2>{user.name}</h2><p>{user.email}</p></div></div>
      <Notice kind="success">{notice}</Notice><Notice>{error}</Notice>
      <div className="form-grid">
        <Field label="Department"><select name="department" required defaultValue={profile?.department ?? ''}>
          <option value="" disabled>Select department</option>{departments.map((value) => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Graduation year"><input name="graduationYear" required type="number" min="2000" max="2100"
          defaultValue={profile?.graduationYear ?? ''} /></Field>
        <Field label="CGPA (out of 10)"><input name="cgpa" required type="number" min="0" max="10" step=".01" defaultValue={profile?.cgpa ?? ''} /></Field>
        <Field label="Active backlogs"><input name="backlogs" required type="number" min="0" max="30" defaultValue={profile?.backlogs ?? 0} /></Field>
      </div>
      <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}<Icon name="check" /></button>
    </form>
    <aside className="profile-summary" aria-label="Saved academic details">
      <div className="profile-summary-head"><Icon name="file" size={24} />
        <h2>{profile ? 'Your profile is ready' : 'Complete your profile'}</h2></div>
      {profile ? <>
        <dl className="profile-facts">
          <div><dt>Department</dt><dd>{profile.department}</dd></div>
          <div><dt>Graduation year</dt><dd>{profile.graduationYear}</dd></div>
          <div><dt>CGPA</dt><dd>{profile.cgpa} / 10</dd></div>
          <div><dt>Active backlogs</dt><dd>{profile.backlogs}</dd></div>
        </dl>
        <a className="profile-next" href="#drives">Explore drives</a>
      </> : <p>Save your department, graduation year, CGPA, and active backlogs to see which drives match your profile.</p>}
    </aside>
    </div>
  </>;
}
