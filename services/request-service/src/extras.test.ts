import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildApp } from './app';

jest.mock('./matching-client', () => ({ matchNearbyProviders: jest.fn().mockResolvedValue(0) }));
jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;
const JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
const DRIVER_ID = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '750e8400-e29b-41d4-a716-446655440000';
const PROVIDER_ID = '850e8400-e29b-41d4-a716-446655440000';
const REQUEST_ID = '650e8400-e29b-41d4-a716-446655440000';

function bearer(id: string, role: 'driver' | 'provider' | 'admin') {
  const token = jwt.sign({ role }, JWT_SECRET, {
    algorithm: 'HS256',
    issuer: 'ridefix',
    subject: id,
    expiresIn: '1h',
  });
  return `Bearer ${token}`;
}

const owners = (status = 'Completed') => ({
  rows: [{ driverId: DRIVER_ID, providerId: PROVIDER_ID, status }],
});

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.AUTH_TRANSITION;
  process.env.JWT_SECRET = JWT_SECRET;
});

describe('reviews', () => {
  it('lets the driver rate a completed request', async () => {
    mockQuery.mockResolvedValueOnce(owners()).mockResolvedValueOnce({ rows: [{ rating: 5 }] });
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/review`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send({ rating: 5, comment: 'Quick and friendly' });
    expect(res.status).toBe(201);
    expect(mockQuery.mock.calls[1][1]).toEqual([
      REQUEST_ID,
      DRIVER_ID,
      PROVIDER_ID,
      5,
      'Quick and friendly',
    ]);
  });

  it('refuses a rating outside 1 to 5', async () => {
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/review`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send({ rating: 6 });
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('refuses another driver', async () => {
    mockQuery.mockResolvedValueOnce(owners());
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/review`)
      .set('Authorization', bearer(OTHER_ID, 'driver'))
      .send({ rating: 4 });
    expect(res.status).toBe(403);
  });

  it('waits until the service is completed', async () => {
    mockQuery.mockResolvedValueOnce(owners('In progress'));
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/review`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send({ rating: 4 });
    expect(res.status).toBe(409);
  });

  it('allows one review per request', async () => {
    mockQuery.mockResolvedValueOnce(owners()).mockResolvedValueOnce({ rows: [] });
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/review`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send({ rating: 4 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('already_reviewed');
  });
});

describe('photos', () => {
  it('stores a JPEG from the request owner', async () => {
    mockQuery
      .mockResolvedValueOnce(owners('Open for bids'))
      .mockResolvedValueOnce({ rows: [{ count: 0 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'p1' }] });
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/photos`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from([0xff, 0xd8, 0xff]));
    expect(res.status).toBe(201);
    expect(Buffer.isBuffer(mockQuery.mock.calls[2][1][2])).toBe(true);
  });

  it('refuses a fourth photo', async () => {
    mockQuery
      .mockResolvedValueOnce(owners('Open for bids'))
      .mockResolvedValueOnce({ rows: [{ count: 3 }] });
    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/photos`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .set('Content-Type', 'image/jpeg')
      .send(Buffer.from([1]));
    expect(res.status).toBe(409);
  });

  it('shows photos to a provider the request was matched to', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ driverId: DRIVER_ID, providerId: null, status: 'Open for bids' }],
      })
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ id: 'p1' }] });
    const res = await request(buildApp())
      .get(`/requests/${REQUEST_ID}/photos`)
      .set('Authorization', bearer(PROVIDER_ID, 'provider'));
    expect(res.status).toBe(200);
    expect(res.body.photos).toHaveLength(1);
  });

  it('hides photos from a provider who was not matched', async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ driverId: DRIVER_ID, providerId: null, status: 'Open for bids' }],
      })
      .mockResolvedValueOnce({ rows: [] });
    const res = await request(buildApp())
      .get(`/requests/${REQUEST_ID}/photos`)
      .set('Authorization', bearer(OTHER_ID, 'provider'));
    expect(res.status).toBe(403);
  });
});
