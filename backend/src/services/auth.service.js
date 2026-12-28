import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, RefreshToken } from '../models/index.js';
import { config } from '../config/env.js';
import { ApiError, requireFound } from '../utils/http.js';

export const refreshAge = 30 * 24 * 60 * 60 * 1000;
const hash = token => createHash('sha256').update(token).digest('hex');
const randomToken = () => randomBytes(32).toString('hex');
const publicUser = ({ id, name, email, avatar, categoryOrder }) => ({ id, name, email, avatar, categoryOrder });
const invalid = () => new ApiError(401, 'Please sign in again.');
// Use a precomputed dummy hash to keep failed-login work consistent without hashing on startup.
const fallbackPassword = '$2b$12$dd7VxXZO306YPGQh4QAnBOIruZXCmbf7.DJi5tsZNINLDbe6L4DGa';

async function issue(user) {
  const refreshToken = randomToken();
  await RefreshToken.init();
  await RefreshToken.create({ userId: user.id, tokenHash: hash(refreshToken), expiresAt: new Date(Date.now() + refreshAge), sessionVersion: user.sessionVersion });
  const accessToken = jwt.sign({ sub: user.id, version: user.sessionVersion }, config.secret, { algorithm: 'HS256', expiresIn: '15m', issuer: 'tasknote' });
  return { accessToken, refreshToken, user: publicUser(user) };
}
export async function signup({ password, ...fields }) {
  const [hashedPassword] = await Promise.all([bcrypt.hash(password, 12), User.init()]);
  return issue(await User.create({ ...fields, password: hashedPassword }));
}
export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password');
  const match = await bcrypt.compare(password, user?.password ?? fallbackPassword);
  if (!user || !match) throw new ApiError(401, 'Email or password is incorrect.');
  return issue(user);
}
export async function refresh(token) {
  if (!token) throw invalid();
  const session = await RefreshToken.findOneAndDelete({ tokenHash: hash(token), expiresAt: { $gt: new Date() } });
  if (!session) throw invalid();
  const user = await User.findById(session.userId);
  if (!user || session.sessionVersion !== user.sessionVersion) throw invalid();
  return issue(user);
}
export async function logout(token) {
  if (token) await RefreshToken.deleteOne({ tokenHash: hash(token) });
}
export async function authenticate(req, _res, next) {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  let payload;
  try {
    payload = jwt.verify(token, config.secret, { algorithms: ['HS256'], issuer: 'tasknote' });
  } catch {
    throw invalid();
  }
  const user = await User.findById(payload.sub).select('name email avatar categoryOrder sessionVersion');
  if (!user || user.sessionVersion !== payload.version) throw invalid();
  req.user = user;
  next();
}
export const getProfile = user => publicUser(user);
export async function updateProfile(user, fields) {
  return publicUser(requireFound(await User.findByIdAndUpdate(user.id, fields, { new: true, runValidators: true })));
}
