import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../server/app.js';
import { hashPassword } from '../server/auth.js';
import { User } from '../server/models.js';

test('placement lifecycle with a real isolated MongoDB database', async (t) => {
  assert.ok(process.env.MONGO_URI, 'Set MONGO_URI before running integration tests.');
  const dbName = 'placement_test_' + randomUUID().replaceAll('-', '').slice(0, 16);
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 8000 });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
  });
  await User.init();
  const password = 'Integration password 27';
  await User.create({
    name: 'Placement Office', email: 'office@campus.test',
    passwordHash: await hashPassword(password), role: 'coordinator',
  });
  const secret = randomUUID() + randomUUID();
  function startApi() {
    return new Promise((resolve, reject) => {
      const instance = createApp(secret).listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
  }
  let server = await startApi();
  function stopApi() {
    return new Promise((resolve) => server.close(resolve));
  }
  t.after(() => server.listening ? stopApi() : undefined);

  async function api(path, { method = 'GET', token, data } = {}) {
    const result = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(data !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    return { status: result.status, body: result.status === 204 ? {} : await result.json() };
  }

  const login = await api('/auth/login', { method: 'POST', data: { email: 'office@campus.test', password } });
  assert.equal(login.status, 200);
  const coordinator = login.body.token;
  const signup = await api('/auth/signup', { method: 'POST',
    data: { name: 'Demo Student', email: 'student@campus.test', password, role: 'coordinator' } });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.user.role, 'student');
  const student = signup.body.token;
  const drive = {
    company: 'Northstar Labs', title: 'Graduate Engineer', location: 'Pune', compensation: '₹8 LPA',
    employmentType: 'Full-time', departments: ['IT'], graduationYear: 2027, minCgpa: 7, maxBacklogs: 0,
    deadline: new Date(Date.now() + 86_400_000).toISOString(), description: 'Build and test product software.',
  };
  const endpoint = '/coordinator/drives';
  assert.equal((await api(endpoint)).status, 401);
  assert.equal((await api(endpoint, { method: 'POST', token: student, data: drive })).status, 403);
  const draft = await api(endpoint, { method: 'POST', token: coordinator, data: drive });
  assert.equal(draft.status, 201);
  const staffPath = endpoint + '/' + draft.body.drive._id;
  const applyPath = '/student/drives/' + draft.body.drive._id + '/applications';
  assert.equal((await api('/student/drives', { token: student })).body.drives.length, 0);
  assert.equal((await api(staffPath, { method: 'PUT', token: coordinator, data: { ...drive, title: 'Software Trainee' } })).status, 200);
  assert.equal((await api(staffPath + '/status', { method: 'PATCH', token: coordinator, data: { status: 'open' } })).status, 200);
  const visible = (await api('/student/drives', { token: student })).body.drives[0];
  assert.equal(visible.title, 'Software Trainee');
  assert.equal(visible.application, null);
  assert.equal((await api(applyPath, { method: 'POST', token: student })).status, 422);
  assert.equal((await api('/student/profile', { method: 'PUT', token: student,
    data: { department: 'IT', graduationYear: 2027, cgpa: 7, backlogs: 0 } })).status, 200);

  const attempts = await Promise.all([1, 2].map(() => api(applyPath, { method: 'POST', token: student })));
  assert.deepEqual(attempts.map((attempt) => attempt.status).sort(), [201, 409]);
  const staffApplications = (await api(staffPath + '/applications', { token: coordinator })).body.applications;
  assert.equal(staffApplications.length, 1);
  const other = await api('/auth/signup', { method: 'POST',
    data: { name: 'Other Student', email: 'other@campus.test', password } });
  assert.equal((await api('/student/drives', { token: other.body.token })).body.drives[0].application, null);

  const applicant = staffApplications[0];
  const stagePath = staffPath + '/applications/' + applicant._id;
  async function stage(currentStage, stage, note = '') {
    return api(stagePath, { method: 'PATCH', token: coordinator, data: { currentStage, stage, note } });
  }
  assert.equal((await stage('Applied', 'Selected')).status, 422);
  assert.equal((await stage('Applied', 'Shortlisted', 'Please wait for instructions.')).status, 200);
  assert.equal((await stage('Applied', 'Rejected')).status, 409);
  assert.equal((await stage('Shortlisted', 'Interview')).status, 200);
  assert.equal((await stage('Interview', 'Selected', 'Check with the placement office.')).status, 200);
  const application = (await api('/student/applications', { token: student })).body.drives[0].application;
  assert.equal(application.stage, 'Selected');
  assert.equal(application.note, 'Check with the placement office.');
  assert.equal((await api(staffPath + '/status', { method: 'PATCH', token: coordinator, data: { status: 'closed' } })).status, 200);
  assert.equal((await api(applyPath, { method: 'POST', token: other.body.token })).status, 409);

  const second = await api(endpoint, { method: 'POST', token: coordinator, data: drive });
  assert.equal((await api(endpoint + '/' + second.body.drive._id, { method: 'DELETE', token: coordinator })).status, 204);

  await stopApi();
  await mongoose.disconnect();
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 8000 });
  server = await startApi();
  const afterRestart = await api('/student/applications', { token: student });
  assert.equal(afterRestart.status, 200);
  assert.equal(afterRestart.body.drives[0].phase, 'closed');
  assert.equal(afterRestart.body.drives[0].application.stage, 'Selected');
  assert.equal(afterRestart.body.drives[0].application.note, 'Check with the placement office.');
});
