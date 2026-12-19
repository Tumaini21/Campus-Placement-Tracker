import mongoose from 'mongoose';
import { departments, driveTypes, transitions } from './domain.js';

const { Schema, model } = mongoose;

const profile = new Schema({
  department: { type: String, enum: departments, required: true },
  graduationYear: { type: Number, min: 2000, max: 2100, required: true },
  cgpa: { type: Number, min: 0, max: 10, required: true },
  backlogs: { type: Number, min: 0, max: 30, required: true },
}, { _id: false });

const user = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'coordinator'], default: 'student', required: true },
  profile,
}, { timestamps: true });

const application = new Schema({
  student: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, maxlength: 254 },
  profile: { type: profile, required: true },
  stage: { type: String, enum: Object.keys(transitions), default: 'Applied', required: true },
  note: { type: String, default: '', maxlength: 400 },
  updatedAt: { type: Date, required: true },
  appliedAt: { type: Date, required: true },
});

const drive = new Schema({
  company: { type: String, required: true, maxlength: 100 },
  title: { type: String, required: true, maxlength: 100 },
  location: { type: String, required: true, maxlength: 100 },
  compensation: { type: String, required: true, maxlength: 100 },
  description: { type: String, required: true, maxlength: 2000 },
  employmentType: { type: String, enum: driveTypes, required: true },
  departments: [{ type: String, enum: departments }],
  graduationYear: { type: Number, min: 2000, max: 2100, required: true },
  minCgpa: { type: Number, min: 0, max: 10, required: true },
  maxBacklogs: { type: Number, min: 0, max: 30, required: true },
  deadline: { type: Date, required: true },
  status: { type: String, enum: ['draft', 'open', 'closed'], default: 'draft', required: true },
  applications: { type: [application], default: [] },
}, { timestamps: true });

drive.index({ status: 1, deadline: 1 });
drive.index({ 'applications.student': 1 });
export const User = model('User', user);
export const Drive = model('Drive', drive);
