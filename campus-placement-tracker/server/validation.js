import { departments, driveTypes } from './domain.js';

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requireValue(condition, message) {
  if (!condition) throw new AppError(400, message);
}

export function string(value, label, min, max) {
  requireValue(typeof value === 'string', label + ' is required.');
  const trimmed = value.trim();
  requireValue(trimmed.length >= min && trimmed.length <= max, label + ' must be ' + min + '–' + max + ' characters.');
  return trimmed;
}

export function number(value, label, min, max, integer = false) {
  requireValue(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max &&
    (!integer || Number.isInteger(value)),
  label + ' must be ' + (integer ? 'a whole number' : 'a number') + ' from ' + min + ' to ' + max + '.');
  return value;
}

export function credentials(body, signup = false) {
  const email = string(body?.email, 'Email', 5, 254).toLowerCase();
  requireValue(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'Enter a valid email address.');
  const password = body?.password;
  requireValue(typeof password === 'string' && password.length >= (signup ? 12 : 1) && password.length <= 128,
    signup ? 'Password must be 12–128 characters.' : 'Enter your password.');
  return { email, password };
}

export function profileInput(body) {
  requireValue(departments.includes(body?.department), 'Choose a valid department.');
  return {
    department: body.department,
    graduationYear: number(body.graduationYear, 'Graduation year', 2000, 2100, true),
    cgpa: number(body.cgpa, 'CGPA', 0, 10),
    backlogs: number(body.backlogs, 'Active backlogs', 0, 30, true),
  };
}

export function driveInput(body) {
  requireValue(driveTypes.includes(body?.employmentType), 'Choose a valid employment type.');
  requireValue(Array.isArray(body.departments) && body.departments.length > 0 &&
    body.departments.length <= departments.length && body.departments.every((item) => departments.includes(item)),
  'Choose at least one valid department.');
  const deadline = typeof body.deadline === 'string' ? new Date(body.deadline) : new Date(NaN);
  requireValue(Number.isFinite(deadline.getTime()) && deadline > new Date(), 'Enter an application deadline in the future.');
  return {
    company: string(body.company, 'Company', 2, 100),
    title: string(body.title, 'Role', 2, 100),
    location: string(body.location, 'Location', 2, 100),
    compensation: string(body.compensation, 'Compensation', 1, 100),
    description: string(body.description, 'Description', 10, 2000),
    employmentType: body.employmentType,
    departments: [...new Set(body.departments)],
    graduationYear: number(body.graduationYear, 'Graduation year', 2000, 2100, true),
    minCgpa: number(body.minCgpa, 'Minimum CGPA', 0, 10),
    maxBacklogs: number(body.maxBacklogs, 'Maximum backlogs', 0, 30, true),
    deadline,
  };
}

export function id(value) {
  requireValue(typeof value === 'string' && /^[a-f\d]{24}$/i.test(value), 'Invalid record ID.');
  return value;
}
