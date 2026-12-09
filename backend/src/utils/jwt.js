import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user) {
  const jti = crypto.randomUUID();
  return {
    jti,
    token: jwt.sign(
      {
        sub: user.id,
        role: user.role,
        tokenVersion: user.token_version,
        jti,
      },
      env.jwt.secret,
      { expiresIn: env.jwt.expiresIn }
    ),
  };
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwt.secret);
}

export function generateOpaqueToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
