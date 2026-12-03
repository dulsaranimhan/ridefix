import request from 'supertest';
import { buildApp, SERVICE_NAME } from './app';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;
const PROVIDER_ID = '22222222-2222-4222-8222-222222222222';

describe(SERVICE_NAME, () => {
  afterEach(() => mockQuery.mockReset());

  it('GET /health returns ok', async () => {
    const res = await request(buildApp()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', service: SERVICE_NAME });
  });

  it('GET /tracking/providers/:id/location returns the last location', async () => {
    const row = {
      providerId: PROVIDER_ID,
      requestId: null,
      lat: 6.9271,
      lng: 79.8612,
      heading: null,
      speed: null,
      updatedAt: '2026-12-03T17:00:00.000Z',
    };
    mockQuery.mockResolvedValueOnce({ rows: [row] });

    const res = await request(buildApp()).get(`/tracking/providers/${PROVIDER_ID}/location`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ location: row });
    expect(mockQuery.mock.calls[0][1]).toEqual([PROVIDER_ID]);
  });

  it('returns 404 when the provider never shared a location', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await request(buildApp()).get(`/tracking/providers/${PROVIDER_ID}/location`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('location_not_found');
  });

  it('returns 400 for a bad provider ID', async () => {
    const res = await request(buildApp()).get('/tracking/providers/not-a-uuid/location');
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
