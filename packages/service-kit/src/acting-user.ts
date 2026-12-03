import type { Request } from 'express';
import { HttpError } from './create-app';
import type { UserRole } from './current-user';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Throws 403 when the signed-in user does not have one of `roles`. Use after currentUser. */
export function requireRole(req: Request, ...roles: UserRole[]): void {
  if (req.user && !roles.includes(req.user.role)) {
    throw new HttpError(403, 'forbidden_role', `Only ${roles.join(' or ')} accounts can do this`);
  }
}

/**
 * The ID of the user doing this action, for a route that only `role` may use. Use after
 * currentUser.
 *
 * With a token it is the token's user, and an old `claimed` ID (a driverId or providerId sent in
 * the body or query) must match it. Without a token, which only gets this far while
 * AUTH_TRANSITION=true, the claimed ID is used as before.
 */
export function actingUserId(
  req: Request,
  role: UserRole,
  claimed: unknown,
  field: string,
  errorCode: string,
): string {
  requireRole(req, role);
  if (req.user) {
    if (claimed !== undefined && claimed !== null && claimed !== req.user.id) {
      throw new HttpError(403, 'user_mismatch', `${field} does not match the signed-in user`);
    }
    return req.user.id;
  }
  if (typeof claimed !== 'string' || !UUID_PATTERN.test(claimed)) {
    throw new HttpError(400, errorCode, `A valid ${field} UUID is required`);
  }
  return claimed;
}
