import mongoose from 'mongoose';
import { Router } from 'express';
import { allow } from './auth.js';
import { applicationUpdateAllowed, drivePhase } from './domain.js';
import { Drive } from './models.js';
import { AppError, driveInput, id, string } from './validation.js';

export const coordinatorRouter = Router();
coordinatorRouter.use(allow('coordinator'));

function driveSummary(document) {
  const { applications, __v, ...drive } = document.toObject();
  return { ...drive, phase: drivePhase(drive), applicationCount: applications.length };
}

coordinatorRouter.get('/drives', async (req, res) => {
  const drives = await Drive.aggregate([
    { $sort: { createdAt: -1, _id: -1 } },
    { $set: { applicationCount: { $size: '$applications' } } },
    { $unset: ['applications', '__v'] },
  ]);
  res.json({ drives: drives.map((drive) => ({ ...drive, phase: drivePhase(drive) })) });
});

coordinatorRouter.post('/drives', async (req, res) => {
  const drive = await Drive.create(driveInput(req.body));
  res.status(201).json({ drive: driveSummary(drive) });
});

coordinatorRouter.put('/drives/:id', async (req, res) => {
  const drive = await Drive.findOneAndUpdate({ _id: id(req.params.id), status: 'draft' },
    driveInput(req.body), { returnDocument: 'after', runValidators: true });
  if (!drive) throw new AppError(409, 'Only existing drafts can be edited.');
  res.json({ drive: driveSummary(drive) });
});

coordinatorRouter.delete('/drives/:id', async (req, res) => {
  const result = await Drive.deleteOne({ _id: id(req.params.id), status: 'draft' });
  if (!result.deletedCount) throw new AppError(409, 'Only existing drafts can be deleted.');
  res.status(204).end();
});

coordinatorRouter.patch('/drives/:id/status', async (req, res) => {
  const driveId = id(req.params.id);
  const target = req.body?.status;
  if (!['open', 'closed'].includes(target)) throw new AppError(400, 'Choose a valid drive status.');
  const filter = target === 'open'
    ? { status: 'draft', deadline: { $gt: new Date() } }
    : { status: 'open' };
  const drive = await Drive.findOneAndUpdate({ _id: driveId, ...filter }, { status: target }, { returnDocument: 'after' });
  if (!drive) throw new AppError(409, 'This action is unavailable. Check the drive status and deadline.');
  res.json({ drive: driveSummary(drive) });
});

coordinatorRouter.get('/drives/:id/applications', async (req, res) => {
  const drive = await Drive.findById(id(req.params.id)).select('company title applications').lean();
  if (!drive) throw new AppError(404, 'Drive not found.');
  res.json({ applications: drive.applications.sort((a, b) => b.appliedAt - a.appliedAt) });
});

coordinatorRouter.patch('/drives/:id/applications/:applicationId', async (req, res) => {
  const driveId = id(req.params.id);
  const applicationId = new mongoose.Types.ObjectId(id(req.params.applicationId));
  const current = req.body?.currentStage;
  const next = req.body?.stage;
  const note = string(req.body?.note ?? '', 'Status note', 0, 400);
  if (!applicationUpdateAllowed(current, next)) throw new AppError(422, 'This stage change is not allowed.');
  const result = await Drive.updateOne({
    _id: driveId,
    applications: { $elemMatch: { _id: applicationId, stage: current } },
  }, { $set: {
    'applications.$.stage': next,
    'applications.$.note': note,
    'applications.$.updatedAt': new Date(),
  } }, { runValidators: true });
  if (!result.modifiedCount) throw new AppError(409, 'The application changed or is unavailable. Refresh the applicant list.');
  res.json({ message: 'Application stage updated.' });
});
