import request from 'supertest';
import { buildApp } from './app';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;
const REQUEST_ID = '33333333-3333-4333-8333-333333333333';
const P1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const P2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const nearby = [
  { providerId: P1, lat: 6.91, lng: 79.87, distanceKm: 2.96, locationUpdatedAt: 'x' },
  { providerId: P2, lat: 6.93, lng: 79.84, distanceKm: 3.93, locationUpdatedAt: 'x' },
];

describe('request matches', () => {
  afterEach(() => mockQuery.mockReset());

  it('POST saves the nearby providers for the request and returns them', async () => {
    mockQuery.mockResolvedValueOnce({ rows: nearby }).mockResolvedValueOnce({ rowCount: 2 });

    const res = await request(buildApp())
      .post(`/matching/requests/${REQUEST_ID}/matches`)
      .send({ lat: 6.901, lng: 79.8545 });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      requestId: REQUEST_ID,
      matches: [
        { providerId: P1, distanceKm: 2.96 },
        { providerId: P2, distanceKm: 3.93 },
      ],
    });
    const [sql, params] = mockQuery.mock.calls[1];
    expect(sql).toContain('INSERT INTO request_matches');
    expect(sql).toContain('ON CONFLICT (request_id, provider_id) DO NOTHING');
    expect(params).toEqual([REQUEST_ID, [P1, P2], [2.96, 3.93]]);
  });

  it('POST with nobody nearby saves nothing', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .post(`/matching/requests/${REQUEST_ID}/matches`)
      .send({ lat: 6.901, lng: 79.8545 });

    expect(res.status).toBe(201);
    expect(res.body.matches).toEqual([]);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('POST rejects a bad request ID or location', async () => {
    const badId = await request(buildApp())
      .post('/matching/requests/nope/matches')
      .send({ lat: 6.9, lng: 79.8 });
    const badLat = await request(buildApp())
      .post(`/matching/requests/${REQUEST_ID}/matches`)
      .send({ lng: 79.8 });
    expect(badId.body.error.code).toBe('invalid_request_id');
    expect(badLat.body.error.code).toBe('invalid_coordinates');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('GET lists the matches for a request', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ providerId: P1, distanceKm: 2.96 }] });
    const res = await request(buildApp()).get(`/matching/requests/${REQUEST_ID}/matches`);
    expect(res.status).toBe(200);
    expect(res.body.matches).toHaveLength(1);
  });
});
