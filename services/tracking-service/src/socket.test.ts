import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Server } from 'socket.io';
import { io as connect, type Socket } from 'socket.io-client';
import type { LocationUpdate } from './location';
import { attachSocketServer, type TrackingOptions } from './socket';

const SECRET = 'test-secret-that-is-at-least-32-characters-long';
const driverId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const requestId = '33333333-3333-4333-8333-333333333333';

/** Signs an HS256 JWT the same way auth-service does, without adding a dependency. */
function token(sub: string, role: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub, role, iss: 'ridefix', iat: now, exp: now + 60 })}`;
  return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}

let io: Server;
let url: string;
const clients: Socket[] = [];

async function start(options?: TrackingOptions) {
  const httpServer = createServer();
  io = attachSocketServer(httpServer, options);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
}

function client(auth: Record<string, unknown>): Socket {
  const socket = connect(url, {
    path: '/tracking/socket.io',
    transports: ['websocket'],
    reconnection: false,
    auth,
  });
  clients.push(socket);
  return socket;
}

const connected = (socket: Socket) =>
  new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  process.env.AUTH_TRANSITION = 'false';
});

afterEach(async () => {
  clients.splice(0).forEach((socket) => socket.close());
  await io.close();
});

describe('tracking socket server', () => {
  it('refuses a connection without a token', async () => {
    await start();
    const error = await connected(client({})).catch((e: Error) => e);
    expect((error as Error).message).toBe('unauthorized');
  });

  it('refuses a token signed with another secret', async () => {
    await start();
    process.env.JWT_SECRET = 'another-secret-that-is-also-32-characters';
    const error = await connected(client({ token: token(driverId, 'driver') })).catch(
      (e: Error) => e,
    );
    expect((error as Error).message).toBe('unauthorized');
  });

  it('accepts userId + role only while AUTH_TRANSITION=true', async () => {
    await start();
    process.env.AUTH_TRANSITION = 'true';
    await expect(connected(client({ userId: driverId, role: 'driver' }))).resolves.toBeUndefined();
  });

  it('sends a provider location to the driver watching that request', async () => {
    const saved: LocationUpdate[] = [];
    await start({ onLocation: (update) => void saved.push(update) });

    const driver = client({ token: token(driverId, 'driver') });
    const provider = client({ token: token(providerId, 'provider') });
    await Promise.all([connected(driver), connected(provider)]);

    expect(await driver.emitWithAck('track:join', { requestId })).toEqual({ ok: true });
    const received = new Promise<LocationUpdate>((resolve) => driver.on('location', resolve));

    const ack = await provider.emitWithAck('location:update', {
      requestId,
      lat: 6.9271,
      lng: 79.8612,
    });
    expect(ack).toEqual({ ok: true });

    const update = await received;
    expect(update).toMatchObject({ requestId, providerId, lat: 6.9271, lng: 79.8612 });
    expect(saved).toHaveLength(1);
  });

  it('does not send a location to a driver watching another request', async () => {
    await start();
    const driver = client({ token: token(driverId, 'driver') });
    const provider = client({ token: token(providerId, 'provider') });
    await Promise.all([connected(driver), connected(provider)]);

    await driver.emitWithAck('track:join', { requestId: '44444444-4444-4444-8444-444444444444' });
    let got = false;
    driver.on('location', () => (got = true));

    await provider.emitWithAck('location:update', { requestId, lat: 6.9, lng: 79.8 });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(got).toBe(false);
  });

  it('saves a location without a requestId but sends it to nobody', async () => {
    const saved: LocationUpdate[] = [];
    await start({ onLocation: (update) => void saved.push(update) });
    const provider = client({ token: token(providerId, 'provider') });
    await connected(provider);

    const ack = await provider.emitWithAck('location:update', { lat: 6.9, lng: 79.8 });

    expect(ack).toEqual({ ok: true });
    expect(saved).toEqual([expect.objectContaining({ providerId, requestId: undefined })]);
  });

  it('refuses to let a user join a request they may not watch', async () => {
    await start({ canWatch: async (user) => user.id === driverId });
    const stranger = client({ token: token('55555555-5555-4555-8555-555555555555', 'driver') });
    const driver = client({ token: token(driverId, 'driver') });
    await Promise.all([connected(stranger), connected(driver)]);

    expect(await stranger.emitWithAck('track:join', { requestId })).toEqual({
      ok: false,
      error: 'forbidden_request',
    });
    expect(await driver.emitWithAck('track:join', { requestId })).toEqual({ ok: true });
  });

  it('only lets providers send locations', async () => {
    await start();
    const driver = client({ token: token(driverId, 'driver') });
    await connected(driver);
    const ack = await driver.emitWithAck('location:update', { requestId, lat: 6.9, lng: 79.8 });
    expect(ack).toEqual({ ok: false, error: 'forbidden_role' });
  });

  it('rejects a bad location with the field that is wrong', async () => {
    await start();
    const provider = client({ token: token(providerId, 'provider') });
    await connected(provider);
    const ack = await provider.emitWithAck('location:update', { requestId, lat: 200, lng: 79.8 });
    expect(ack).toEqual({ ok: false, error: 'invalid_lat' });
  });
});
