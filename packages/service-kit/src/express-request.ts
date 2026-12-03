import type { CurrentUser } from './current-user';

// Adds `req.user` to Express requests. This is a .ts file (not .d.ts) so the build copies it into
// dist/, and every service that imports @ridefix/service-kit gets the type too.
declare global {
  namespace Express {
    interface Request {
      user?: CurrentUser;
    }
  }
}

export {};
