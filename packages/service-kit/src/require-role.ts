import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './create-app';
import { currentUser, type UserRole } from './current-user';

/**
 * Checks the RideFix login token (currentUser), then allows only the listed roles.
 * Use it per route: app.post('/requests', ...requireRole('driver'), handler)
 */
export function requireRole(...roles: UserRole[]) {
  const checkRole = (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({
        error: { code: 'forbidden', message: `This action needs a ${roles.join(' or ')} account` },
      });
      return;
    }
    next();
  };
  return [currentUser, checkRole] as const;
}

/** The signed-in user's ID. Call only after requireRole/currentUser. */
export function userId(req: Request): string {
  if (!req.user) throw new HttpError(401, 'missing_token', 'Sign in first');
  return req.user.id;
}

/** The raw Authorization header, so a service can call another service as the same user. */
export function forwardAuth(req: Request): Record<string, string> {
  const value = req.header('authorization');
  return value ? { Authorization: value } : {};
}
