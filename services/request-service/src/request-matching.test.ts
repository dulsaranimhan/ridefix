import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildApp } from './app';

jest.mock('./matching-client', () => ({ matchNearbyProviders: jest.fn() }));
jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';
import { matchNearbyProviders } from './matching-client';

const mockQuery = pool.query as jest.Mock;
const mockMatch = matchNearbyProviders as jest.Mock;
const SECRET = 'test-secret-that-is-at-least-32-characters-long';
const DRIVER_ID = '550e8400-e29b-41d4-a716-446655440000';
const PROVIDER_ID = '650e8400-e29b-41d4-a716-446655440000';
const REQUEST_ID = '750e8400-e29b-41d4-a716-446655440000';

const bearer = (sub: string, role: string) =>
  `Bearer ${jwt.sign({ sub, role }, SECRET, { algorithm: 'HS256', issuer: 'ridefix' })}`;

const newRequest = {
  serviceType: 'Roadside Assistance',
  problemDescription: 'Flat tyre',
  locationLatitude: 6.901,
  locationLongitude: 79.8545,
};

describe('matching nearby providers to requests', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.JWT_SECRET = SECRET;
    process.env.AUTH_TRANSITION = 'true';
  });

  it('asks Matching for nearby providers after creating a request', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'Open for bids' }] });
    mockMatch.mockResolvedValueOnce(2);

    const res = await request(buildApp())
      .post('/requests')
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send(newRequest);

    expect(res.status).toBe(201);
    expect(res.body.matchedProviders).toBe(2);
    expect(mockMatch).toHaveBeenCalledWith(REQUEST_ID, 6.901, 79.8545);
  });

  it('still creates the request when Matching is down', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'Open for bids' }] });
    mockMatch.mockResolvedValueOnce(null);

    const res = await request(buildApp())
      .post('/requests')
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send(newRequest);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ request: { id: REQUEST_ID }, matchedProviders: null });
  });

  it('shows a signed-in provider only the requests matched to them', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await request(buildApp())
      .get('/requests/open')
      .set('Authorization', bearer(PROVIDER_ID, 'provider'));

    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain('FROM request_matches m');
    expect(params).toEqual([PROVIDER_ID]);
  });

  it('filters by ?providerId when the Provider app has no token yet', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await request(buildApp())
      .get(`/requests/open?providerId=${PROVIDER_ID}`)
      .set('X-User-Role', 'provider');
    expect(mockQuery.mock.calls[0][1]).toEqual([PROVIDER_ID]);
  });

  it('shows admins every open request', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await request(buildApp())
      .get('/requests/open')
      .set('Authorization', bearer(DRIVER_ID, 'admin'));
    expect(mockQuery.mock.calls[0][1]).toEqual([null]);
  });

  it('rejects a providerId that is not a UUID', async () => {
    const res = await request(buildApp()).get('/requests/open?providerId=abc');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_provider_id');
  });
});
