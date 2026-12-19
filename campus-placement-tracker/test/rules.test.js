import assert from 'node:assert/strict';
import test from 'node:test';
import { applicationUpdateAllowed, drivePhase, eligibility } from '../server/domain.js';
import { credentials, driveInput, id, profileInput } from '../server/validation.js';

const drive = {
  company: 'Northstar Labs', title: 'Graduate Engineer', location: 'Pune',
  employmentType: 'Full-time', compensation: '₹8 LPA',
  description: 'Build and test product software.', departments: ['IT'], graduationYear: 2027,
  minCgpa: 7, maxBacklogs: 1, status: 'open', deadline: '2035-01-01T12:00:00.000Z',
};
const profile = { department: 'IT', graduationYear: 2027, cgpa: 7, backlogs: 1 };

test('eligibility accepts inclusive CGPA and backlog boundaries', () => {
  assert.deepEqual(eligibility(drive, profile), []);
});

test('eligibility reports all four mismatches and an absent profile', () => {
  assert.equal(eligibility(drive, { department: 'Civil', graduationYear: 2028, cgpa: 6, backlogs: 2 }).length, 4);
  assert.match(eligibility(drive)[0], /profile/i);
});

test('deadline is an exclusive cutoff and closed drives stay closed', () => {
  assert.equal(drivePhase(drive, new Date('2035-01-01T11:59:59.999Z')), 'open');
  assert.equal(drivePhase(drive, new Date(drive.deadline)), 'expired');
  assert.equal(drivePhase({ ...drive, status: 'closed' }, new Date(drive.deadline)), 'closed');
});

test('application stages reject unexpected, skipped, and terminal transitions', () => {
  assert.equal(applicationUpdateAllowed('Applied', 'Shortlisted'), true);
  assert.equal(applicationUpdateAllowed('Interview', 'Selected'), true);
  for (const [current, next] of [['Applied', 'Selected'], ['Selected', 'Rejected'], ['__proto__', 'Applied'], [[], 'Applied']]) {
    assert.equal(applicationUpdateAllowed(current, next), false);
  }
});

test('drive input is whitelisted and rejects past deadlines and invalid departments', () => {
  const fields = { ...drive, deadline: new Date(Date.now() + 60_000).toISOString() };
  assert.equal(Object.hasOwn(driveInput({ ...fields, status: 'open', applications: [] }), 'status'), false);
  assert.deepEqual(driveInput({ ...fields, departments: ['IT', 'IT'] }).departments, ['IT']);
  assert.throws(() => driveInput({ ...fields, deadline: '2000-01-01' }), /deadline/);
  assert.throws(() => driveInput({ ...fields, departments: ['Unknown'] }), /department/);
});

test('profile and credential inputs handle invalid values and normalize email only', () => {
  assert.deepEqual(profileInput(profile), profile);
  assert.throws(() => profileInput({ ...profile, backlogs: .5 }), /whole number/);
  assert.throws(() => profileInput({ ...profile, cgpa: '7' }), /CGPA/);
  assert.deepEqual(credentials({ email: ' Student@Campus.Test ', password: ' demo password ' }, true),
    { email: 'student@campus.test', password: ' demo password ' });
  assert.throws(() => id('not-an-id'), /Invalid/);
});
