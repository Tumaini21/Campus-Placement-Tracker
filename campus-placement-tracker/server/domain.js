export const departments = ['IT', 'Computer Engineering', 'EXTC', 'Mechanical', 'Civil', 'Electrical', 'Other'];
export const driveTypes = ['Full-time', 'Internship', 'Internship + PPO'];
export const transitions = {
  Applied: ['Shortlisted', 'Rejected'],
  Shortlisted: ['Interview', 'Rejected'],
  Interview: ['Selected', 'Rejected'],
  Selected: [],
  Rejected: [],
};
export const maxApplications = 500;

export function eligibility(drive, profile) {
  if (!profile) return ['Complete your academic profile to apply.'];
  const issues = [];
  if (!drive.departments.includes(profile.department)) issues.push('Your department is not listed.');
  if (profile.graduationYear !== drive.graduationYear) issues.push('Your graduation year does not match.');
  if (profile.cgpa < drive.minCgpa) issues.push('Minimum CGPA: ' + drive.minCgpa.toFixed(1) + '.');
  if (profile.backlogs > drive.maxBacklogs) issues.push('Maximum active backlogs: ' + drive.maxBacklogs + '.');
  return issues;
}

export function drivePhase(drive, now = new Date()) {
  if (drive.status === 'open' && new Date(drive.deadline) <= now) return 'expired';
  return drive.status;
}

export function applicationUpdateAllowed(current, next) {
  return typeof current === 'string' && Object.hasOwn(transitions, current) && transitions[current].includes(next);
}
