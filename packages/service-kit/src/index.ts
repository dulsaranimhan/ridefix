// Adds req.user to Express types for every service that imports service-kit.
import './express-augment';
export { createServiceApp, HttpError, type ServiceInfo } from './create-app';
export { readPort } from './config';
export { requireRole, userId, forwardAuth } from './require-role';

export { currentUser, verifyUserToken, signUserToken, JWT_ISSUER } from './current-user';
export type { CurrentUser, UserRole } from './current-user';
