import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { User } from './models.js';
import { AppError } from './validation.js';

const deriveKey = promisify(scrypt);
const missingAccountHash = '0'.repeat(32) + ':' + '0'.repeat(128);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

export async function matchesPassword(password, hash = missingAccountHash) {
  const [salt, value] = hash.split(':');
  const expected = Buffer.from(value, 'hex');
  const actual = await deriveKey(password, salt, expected.length);
  return timingSafeEqual(actual, expected);
}

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, profile: user.profile ?? null };
}

export function tokenFor(user, secret) {
  return jwt.sign({}, secret, { algorithm: 'HS256', subject: user.id, expiresIn: '8h', issuer: 'campus-placement' });
}

export function authenticate(secret) {
  return async (req, res, next) => {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer ')) throw new AppError(401, 'Sign in to continue.');
    let claims;
    try {
      claims = jwt.verify(header.slice(7), secret, { algorithms: ['HS256'], issuer: 'campus-placement' });
    } catch {
      throw new AppError(401, 'Your session expired. Sign in again.');
    }
    const user = await User.findById(claims.sub);
    if (!user) throw new AppError(401, 'Sign in again.');
    req.user = user;
    next();
  };
}

export function allow(role) {
  return (req, res, next) => {
    if (req.user.role !== role) throw new AppError(403, 'You do not have permission to do that.');
    next();
  };
}
