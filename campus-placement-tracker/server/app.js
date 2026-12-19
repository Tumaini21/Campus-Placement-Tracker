import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate, hashPassword, matchesPassword, publicUser, tokenFor } from './auth.js';
import { User } from './models.js';
import { AppError, credentials, string } from './validation.js';
import { studentRouter } from './student.js';
import { coordinatorRouter } from './coordinator.js';

export function createApp(secret) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('Set JWT_SECRET to at least 32 characters.');
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    });
    next();
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));

  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Try again in 15 minutes.' },
  });
  const signedIn = authenticate(secret);
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.post('/api/auth/signup', authLimit, async (req, res) => {
    const { email, password } = credentials(req.body, true);
    const name = string(req.body?.name, 'Name', 2, 100);
    const user = await User.create({ name, email, passwordHash: await hashPassword(password), role: 'student' });
    res.status(201).json({ user: publicUser(user), token: tokenFor(user, secret) });
  });
  app.post('/api/auth/login', authLimit, async (req, res) => {
    const { email, password } = credentials(req.body);
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!(await matchesPassword(password, user?.passwordHash)) || !user) {
      throw new AppError(401, 'Email or password is incorrect.');
    }
    res.json({ user: publicUser(user), token: tokenFor(user, secret) });
  });
  app.get('/api/auth/me', signedIn, (req, res) => res.json({ user: publicUser(req.user) }));
  app.use('/api/student', signedIn, studentRouter);
  app.use('/api/coordinator', signedIn, coordinatorRouter);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found.' }));

  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  if (existsSync(join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get('/', (req, res) => res.sendFile(join(dist, 'index.html')));
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof AppError) return res.status(error.status).json({ message: error.message });
    if (error.code === 11000) return res.status(409).json({ message: 'An account already uses this email address.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON payload.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large.' });
    if (error.name === 'ValidationError') return res.status(400).json({ message: 'Some fields contain invalid values.' });
    console.error('Request failed:', error.name);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  });
  return app;
}
