import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  authTransitionEnabled,
  verifyUserToken,
  type CurrentUser,
  type UserRole,
} from '@ridefix/service-kit';
import { isUuid, parseLocation, type LocationUpdate } from './location';

/** Socket.IO path. Kong forwards /tracking/* to this service without stripping it. */
export const SOCKET_PATH = '/tracking/socket.io';

/** Everyone watching one request (its driver, and later admins) shares this room. */
export const roomFor = (requestId: string) => `request:${requestId}`;

type Ack = (result: { ok: true } | { ok: false; error: string }) => void;

export interface TrackingOptions {
  /** Called for every valid provider location, before it is sent to the room (Step 2 saves it). */
  onLocation?: (update: LocationUpdate) => Promise<void> | void;
  /** Checked on `track:join`. Leave out to let any signed-in user join (tests). */
  canWatch?: (user: CurrentUser, requestId: string, token?: string) => Promise<boolean>;
}

function isUserRole(role: unknown): role is UserRole {
  return role === 'driver' || role === 'provider' || role === 'admin';
}

/**
 * Who is connecting. Apps send `auth: { token }` with the JWT from auth-service.
 * While AUTH_TRANSITION=true, apps without a token may send `auth: { userId, role }` instead.
 */
export function userFromHandshake(auth: Record<string, unknown>): CurrentUser | null {
  if (typeof auth.token === 'string') {
    const secret = process.env.JWT_SECRET;
    return secret ? verifyUserToken(auth.token, secret) : null;
  }
  if (authTransitionEnabled() && isUuid(auth.userId) && isUserRole(auth.role)) {
    return { id: auth.userId, role: auth.role };
  }
  return null;
}

/** Safe ack: a client may emit without a callback. */
function reply(ack: unknown): Ack {
  return typeof ack === 'function' ? (ack as Ack) : () => undefined;
}

/**
 * Live provider location over Socket.IO.
 *
 * - Driver: `track:join { requestId }` to start receiving `location` events for that request,
 *   `track:leave { requestId }` to stop.
 * - Provider: `location:update { requestId?, lat, lng, heading?, speed? }` every few seconds.
 *   Without a requestId (online, no job yet) the location is saved but sent to nobody.
 *
 * `track:join` checks with `canWatch` that the user is the request's driver or provider (or an
 * admin), so nobody can follow someone else's job. Not checked yet: that a provider sending a
 * location is the one assigned to the request.
 */
export function attachSocketServer(httpServer: HttpServer, options: TrackingOptions = {}): Server {
  const io = new Server(httpServer, { path: SOCKET_PATH, cors: { origin: '*' } });

  io.use((socket, next) => {
    const user = userFromHandshake(socket.handshake.auth ?? {});
    if (!user) {
      next(new Error('unauthorized'));
      return;
    }
    socket.data.user = user;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as CurrentUser;

    socket.on('track:join', async (payload: unknown, ack?: unknown) => {
      const requestId = (payload as { requestId?: unknown } | null)?.requestId;
      if (!isUuid(requestId)) return reply(ack)({ ok: false, error: 'invalid_request_id' });
      const token = socket.handshake.auth?.token;
      if (
        options.canWatch &&
        !(await options.canWatch(user, requestId, typeof token === 'string' ? token : undefined))
      ) {
        return reply(ack)({ ok: false, error: 'forbidden_request' });
      }
      await socket.join(roomFor(requestId));
      reply(ack)({ ok: true });
    });

    socket.on('track:leave', async (payload: unknown, ack?: unknown) => {
      const requestId = (payload as { requestId?: unknown } | null)?.requestId;
      if (!isUuid(requestId)) return reply(ack)({ ok: false, error: 'invalid_request_id' });
      await socket.leave(roomFor(requestId));
      reply(ack)({ ok: true });
    });

    socket.on('location:update', async (payload: unknown, ack?: unknown) => {
      if (user.role !== 'provider') return reply(ack)({ ok: false, error: 'forbidden_role' });

      const parsed = parseLocation(payload);
      if (!parsed.ok) return reply(ack)({ ok: false, error: parsed.error });

      const update: LocationUpdate = {
        ...parsed.value,
        providerId: user.id,
        at: new Date().toISOString(),
      };

      try {
        await options.onLocation?.(update);
      } catch (error) {
        console.error('[tracking-service] could not handle location', error);
        return reply(ack)({ ok: false, error: 'location_not_saved' });
      }

      // No job yet: the location is only saved (for nearby matching), nobody is watching it live.
      if (update.requestId) socket.to(roomFor(update.requestId)).emit('location', update);
      reply(ack)({ ok: true });
    });
  });

  return io;
}
