import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Account from '../models/Account.js';
import { HttpError, denied } from '../utils/http.js';

export const signToken = (user, remember) =>
  jwt.sign({ uid: String(user._id), v: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: remember ? '30d' : '12h' });

export async function requireAuth(req, _res, next) {
  const expired = new HttpError(401, 'Please sign in again.');
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    throw expired;
  }
  const user = await User.findById(claims.uid).select('+tokenVersion');
  if (!user || (user.tokenVersion || 0) !== claims.v) throw expired;
  const account = await Account.findById(user.account);
  if (!account) throw expired;
  Object.assign(req, { user, account });
  next();
}

export const only = (role) => (req, _res, next) => {
  if (req.user.role !== role) throw denied();
  next();
};
