import { Router } from 'express';
import { allow, publicUser } from './auth.js';
import { drivePhase, eligibility, maxApplications } from './domain.js';
import { Drive, User } from './models.js';
import { AppError, id, profileInput } from './validation.js';

export const studentRouter = Router();
studentRouter.use(allow('student'));

function studentDriveFields(studentId) {
  return {
    company: 1, title: 1, location: 1, compensation: 1, description: 1,
    employmentType: 1, departments: 1, graduationYear: 1, minCgpa: 1,
    maxBacklogs: 1, deadline: 1, status: 1,
    applications: { $elemMatch: { student: studentId } },
  };
}

function summaries(drives, profile) {
  return drives.map(({ applications, __v, ...drive }) => ({
    ...drive,
    phase: drivePhase(drive),
    eligibilityIssues: eligibility(drive, profile),
    application: applications?.[0] ?? null,
  }));
}

studentRouter.put('/profile', async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user.id, { profile: profileInput(req.body) }, { returnDocument: 'after', runValidators: true });
  res.json({ user: publicUser(user) });
});

studentRouter.get('/drives', async (req, res) => {
  const drives = await Drive.find({ status: { $in: ['open', 'closed'] } })
    .select(studentDriveFields(req.user._id))
    .sort({ deadline: 1, _id: 1 }).lean();
  res.json({ drives: summaries(drives, req.user.profile) });
});

studentRouter.get('/applications', async (req, res) => {
  const drives = await Drive.find({ 'applications.student': req.user._id })
    .select(studentDriveFields(req.user._id)).lean();
  const applied = summaries(drives, req.user.profile)
    .sort((a, b) => b.application.appliedAt - a.application.appliedAt);
  res.json({ drives: applied });
});

studentRouter.post('/drives/:id/applications', async (req, res) => {
  const driveId = id(req.params.id);
  const drive = await Drive.findOne({ _id: driveId, status: { $in: ['open', 'closed'] } })
    .select(studentDriveFields(req.user._id)).lean();
  if (!drive) throw new AppError(404, 'Drive not found.');
  if (drive.applications?.length) throw new AppError(409, 'You already applied for this drive.');
  if (drivePhase(drive) !== 'open') throw new AppError(409, 'This drive is no longer accepting applications.');
  const issues = eligibility(drive, req.user.profile);
  if (issues.length) throw new AppError(422, issues.join(' '));

  const now = new Date();
  const application = {
    student: req.user._id,
    name: req.user.name,
    email: req.user.email,
    profile: req.user.profile.toObject(),
    stage: 'Applied',
    appliedAt: now,
    updatedAt: now,
  };
  const result = await Drive.updateOne({
    _id: driveId,
    status: 'open',
    deadline: { $gt: now },
    'applications.student': { $ne: req.user._id },
    ['applications.' + (maxApplications - 1)]: { $exists: false },
  }, { $push: { applications: application } }, { runValidators: true });
  if (!result.modifiedCount) throw new AppError(409, 'You already applied, or this drive is no longer accepting applications.');
  res.status(201).json({ message: 'Application submitted.' });
});
