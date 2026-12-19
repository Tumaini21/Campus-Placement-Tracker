import { useState } from 'react';
import { departments, driveTypes, transitions } from '../server/domain.js';
import { Badge, Empty, Field, Icon, Notice, ResourceMessage, Stat, formatDate, initials, request, useResource } from './ui.jsx';

function localDeadline(date) {
  if (!date) return '';
  const time = new Date(date);
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function DriveForm({ drive, token, onCancel, onSave }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const data = Object.fromEntries(form);
    data.departments = form.getAll('departments');
    if (!data.departments.length) return setError('Choose at least one eligible department.');
    for (const field of ['graduationYear', 'minCgpa', 'maxBacklogs']) data[field] = Number(data[field]);
    data.deadline = new Date(data.deadline).toISOString();
    setBusy(true);
    setError('');
    try {
      await request('/coordinator/drives' + (drive ? '/' + drive._id : ''),
        { method: drive ? 'PUT' : 'POST', data, token });
      onSave(drive ? 'Drive draft updated.' : 'Drive saved as a draft. Publish it when ready.');
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="text-button back" onClick={onCancel} disabled={busy}>‹ Back to drives</button>
    <div className="page-heading"><p className="eyebrow">DRIVE MANAGEMENT</p><h1>{drive ? 'Edit draft' : 'Create a placement drive'}</h1>
      <p>Set the role details, application deadline, and eligibility criteria.</p></div>
    <form className="form-panel" onSubmit={submit}>
      <Notice>{error}</Notice>
      <div className="form-grid">
        <Field label="Company"><input name="company" defaultValue={drive?.company} minLength={2} maxLength={100} required /></Field>
        <Field label="Role title"><input name="title" defaultValue={drive?.title} minLength={2} maxLength={100} required /></Field>
        <Field label="Location"><input name="location" defaultValue={drive?.location} minLength={2} maxLength={100} required /></Field>
        <Field label="Compensation"><input name="compensation" defaultValue={drive?.compensation} placeholder="e.g. ₹8 LPA" maxLength={100} required /></Field>
        <Field label="Employment type"><select name="employmentType" defaultValue={drive?.employmentType ?? driveTypes[0]}>
          {driveTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
        <Field label="Application deadline" hint="Times use your device’s local timezone.">
          <input name="deadline" type="datetime-local" defaultValue={localDeadline(drive?.deadline)} required /></Field>
        <Field label="Graduation year"><input name="graduationYear" type="number" min="2000" max="2100"
          defaultValue={drive?.graduationYear ?? new Date().getFullYear() + 1} required /></Field>
        <Field label="Minimum CGPA"><input name="minCgpa" type="number" min="0" max="10" step=".01" defaultValue={drive?.minCgpa ?? 7} required /></Field>
        <Field label="Maximum active backlogs"><input name="maxBacklogs" type="number" min="0" max="30"
          defaultValue={drive?.maxBacklogs ?? 0} required /></Field>
      </div>
      <fieldset><legend>Eligible departments</legend><div className="checkboxes">{departments.map((department) =>
        <label key={department}><input type="checkbox" name="departments" value={department}
          defaultChecked={drive?.departments.includes(department) ?? false} />{department}</label>)}</div></fieldset>
      <Field label="Role description"><textarea name="description" rows={4} defaultValue={drive?.description}
        minLength={10} maxLength={2000} required /></Field>
      <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}<Icon name="check" /></button>
    </form>
  </>;
}

function ApplicationForm({ application, token, drive, onUpdated }) {
  const options = transitions[application.stage];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    const { stage, note } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await request('/coordinator/drives/' + drive._id + '/applications/' + application._id, {
        token, method: 'PATCH', data: { currentStage: application.stage, stage, note },
      });
      onUpdated();
    } catch (issue) {
      setError(issue.message);
    } finally {
      setBusy(false);
    }
  }

  return <article className="applicant">
    <div className="applicant-head"><div><h3>{application.name}</h3><p>{application.email}</p></div><Badge value={application.stage} /></div>
    <div className="applicant-meta"><span>{application.profile.department}</span><span>Class of {application.profile.graduationYear}</span>
      <span>{application.profile.cgpa} CGPA</span><span>{application.profile.backlogs} active backlogs</span></div>
    {application.note && <p className="status-note"><strong>Current note</strong> {application.note}</p>}
    <Notice>{error}</Notice>
    {options.length > 0 && <form className="stage-form" onSubmit={save}>
      <Field label="Next stage"><select name="stage" required defaultValue=""><option value="" disabled>Select a stage</option>
        {options.map((stage) => <option key={stage}>{stage}</option>)}</select></Field>
      <Field label="Note for student"><input name="note" maxLength={400} placeholder="Optional" /></Field>
      <button className="button primary compact" disabled={busy}>{busy ? 'Updating…' : 'Update stage'}</button>
    </form>}
  </article>;
}

function Applicants({ drive, token, onBack }) {
  const resource = useResource('/coordinator/drives/' + drive._id + '/applications', token);
  const [message, setMessage] = useState('');
  return <>
    <button className="text-button back" onClick={onBack}>‹ Back to drives</button>
    <div className="page-heading"><p className="eyebrow">{drive.company}</p><h1>{drive.title}</h1>
      <p>Review applicants and update their placement stage.</p></div>
    <div className="section-title"><h2>Applicants{resource.data ? ' (' + resource.data.applications.length + ')' : ''}</h2>
      <button className="button secondary compact" onClick={resource.reload} disabled={resource.loading}>Refresh</button></div>
    <Notice kind="success">{message}</Notice>
    <ResourceMessage resource={resource} />
    {resource.data && (resource.data.applications.length ? <div className="applicant-list">
      {resource.data.applications.map((application) => <ApplicationForm key={application._id + application.stage}
        application={application} drive={drive} token={token} onUpdated={() => { setMessage('Application stage updated.'); resource.reload(); }} />)}
    </div> : <Empty title="No applicants yet">Submitted student applications will appear here.</Empty>)}
  </>;
}

export function CoordinatorHome({ token }) {
  const resource = useResource('/coordinator/drives', token);
  const [screen, setScreen] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const drives = resource.data?.drives ?? [];
  const active = drives.filter((drive) => drive.phase === 'open').length;
  const applicationCount = drives.reduce((sum, drive) => sum + drive.applicationCount, 0);
  const shown = drives.filter((drive) => (filter === 'all' || drive.phase === filter) &&
    (drive.company + ' ' + drive.title).toLowerCase().includes(search.trim().toLowerCase()));

  function saved(note) {
    setScreen(null);
    setMessage(note);
    setError('');
    resource.reload();
  }

  async function act(drive, action) {
    if (action === 'delete' && !window.confirm('Delete this draft?')) return;
    if (action === 'closed' && !window.confirm('Close applications for this drive?')) return;
    setBusy(drive._id);
    setError('');
    setMessage('');
    try {
      const path = '/coordinator/drives/' + drive._id;
      if (action === 'delete') await request(path, { token, method: 'DELETE' });
      else await request(path + '/status', { token, method: 'PATCH', data: { status: action } });
      saved(action === 'open' ? 'Drive published.' : action === 'closed' ? 'Applications are closed.' : 'Draft deleted.');
    } catch (issue) {
      setError(issue.message);
      resource.reload();
    } finally {
      setBusy('');
    }
  }

  if (screen?.type === 'form') return <DriveForm drive={screen.drive} token={token} onCancel={() => setScreen(null)} onSave={saved} />;
  if (screen?.type === 'applicants') return <Applicants drive={screen.drive} token={token} onBack={() => { setScreen(null); resource.reload(); }} />;

  return <>
    <section className="hero">
      <div><p className="eyebrow">PLACEMENT OFFICE</p><h1>Manage placement drives.</h1>
        <p>Publish opportunities, review applications, and keep students up to date.</p>
        <button className="hero-link" onClick={() => setScreen({ type: 'form' })}><Icon name="plus" size={17} />Create drive</button></div>
      <div className="hero-art" aria-hidden="true"><div /><div /><div /><span><Icon name="trend" size={49} /></span></div>
    </section>
    <div className="stat-grid">
      <Stat name="Total drives" value={resource.data ? drives.length : '—'} subtitle="Drafts and published drives" icon="briefcase" tone="mint" />
      <Stat name="Open drives" value={resource.data ? active : '—'} subtitle="Accepting applications" icon="clock" tone="gold" />
      <Stat name="Applications" value={resource.data ? applicationCount : '—'} subtitle="Across all drives" icon="file" tone="lavender" />
    </div>
    <section className="records">
      <div className="section-title"><div><h2>All placement drives</h2><p>Manage drafts and follow applicant activity.</p></div>
        <div className="filters"><label className="search"><Icon name="search" /><input type="search" aria-label="Search drives"
          placeholder="Search company or role" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <select value={filter} aria-label="Drive status" onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All statuses</option><option value="draft">Draft</option><option value="open">Open</option>
            <option value="expired">Expired</option><option value="closed">Closed</option></select></div></div>
      <Notice>{error}</Notice><Notice kind="success">{message}</Notice><ResourceMessage resource={resource} />
      {resource.data && (shown.length ? <div className="table-wrap"><table>
        <thead><tr><th scope="col">Company / role</th><th scope="col">Status</th><th scope="col">Deadline</th>
          <th scope="col">Applicants</th><th scope="col">Actions</th></tr></thead>
        <tbody>{shown.map((drive) => <tr key={drive._id}>
          <td><div className="table-company"><span className="company-icon">{initials(drive.company)}</span>
            <div><strong>{drive.title}</strong><span>{drive.company}</span></div></div></td>
          <td><Badge value={drive.phase} /></td><td>{formatDate(drive.deadline)}</td><td>{drive.applicationCount}</td>
          <td><div className="row-actions">
            {drive.status === 'draft' ? <>
              <button disabled={Boolean(busy) || resource.loading} className="text-button" onClick={() => setScreen({ type: 'form', drive })}>Edit</button>
              <button disabled={Boolean(busy) || resource.loading} className="text-button" onClick={() => act(drive, 'open')}>Publish</button>
              <button disabled={Boolean(busy) || resource.loading} className="text-button danger" onClick={() => act(drive, 'delete')}>Delete draft</button>
            </> : <>
              <button className="text-button" onClick={() => setScreen({ type: 'applicants', drive })}>View applicants</button>
              {drive.status === 'open' && <button disabled={Boolean(busy) || resource.loading} className="text-button danger"
                onClick={() => act(drive, 'closed')}>Close</button>}
            </>}
            {busy === drive._id && <span role="status">Updating…</span>}
          </div></td>
        </tr>)}</tbody>
      </table></div> : <Empty title="No matching drives">{search || filter !== 'all' ? 'Change the search or filters.' : 'Create a drive to get started.'}</Empty>)}
    </section>
  </>;
}
