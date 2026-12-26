import * as auth from '../services/auth.service.js';
import { config } from '../config/env.js';
const cookie = 'tasknote_refresh';
const options = { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/api/v1/auth' };
function respond(res, { refreshToken, ...data }, status = 200) {
  res.cookie(cookie, refreshToken, { ...options, maxAge: auth.refreshAge }).status(status).json(data);
}
export const signup = async (req, res) => respond(res, await auth.signup(req.input.body), 201);
export const login = async (req, res) => respond(res, await auth.login(req.input.body));
export const refresh = async (req, res) => respond(res, await auth.refresh(req.cookies[cookie]));
export async function logout(req, res) {
  await auth.logout(req.cookies[cookie]);
  res.clearCookie(cookie, options).sendStatus(204);
}
export const me = (req, res) => res.json(auth.getProfile(req.user));
export const profile = async (req, res) => res.json(await auth.updateProfile(req.user, req.input.body));

function mobileToken(req) {
  return req.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
}

function mobileResponse(res, session, status = 200) {
  res.set('Cache-Control', 'no-store').status(status).json(session);
}

export const mobileSignup = async (req, res) => mobileResponse(res, await auth.signup(req.input.body), 201);
export const mobileLogin = async (req, res) => mobileResponse(res, await auth.login(req.input.body));
export const mobileRefresh = async (req, res) => mobileResponse(res, await auth.refresh(mobileToken(req)));
export async function mobileLogout(req, res) {
  await auth.logout(mobileToken(req));
  res.sendStatus(204);
}
