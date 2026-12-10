import request from 'supertest';
import { buildApp } from './app';
import { DEFAULT_LIMIT, DEFAULT_RADIUS_KM, FRESH_MINUTES, parseNearbyQuery } from './nearby';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;

describe('parseNearbyQuery', () => {
  it('fills in the default radius and limit', () => {
    expect(parseNearbyQuery({ lat: '6.9271', lng: '79.8612' })).toEqual({
      lat: 6.9271,
      lng: 79.8612,
      radiusKm: DEFAULT_RADIUS_KM,
      limit: DEFAULT_LIMIT,
    });
  });

  it.each([
    [{ lng: '79.8' }, 'invalid_coordinates'],
    [{ lat: '95', lng: '79.8' }, 'invalid_coordinates'],
    [{ lat: '6.9', lng: 'abc' }, 'invalid_coordinates'],
    [{ lat: '6.9', lng: '79.8', radiusKm: '0' }, 'invalid_radius'],
    [{ lat: '6.9', lng: '79.8', radiusKm: '51' }, 'invalid_radius'],
    [{ lat: '6.9', lng: '79.8', limit: '2.5' }, 'invalid_limit'],
    [{ lat: '6.9', lng: '79.8', limit: '0' }, 'invalid_limit'],
  ])('rejects %j with %s', (query, code) => {
    expect(() => parseNearbyQuery(query)).toThrow(expect.objectContaining({ code }));
  });
});

describe('GET /matching/nearby', () => {
  afterEach(() => mockQuery.mockReset());

  it('returns providers from the query, nearest first as the database orders them', async () => {
    const providers = [
      {
        providerId: 'a',
        lat: 6.93,
        lng: 79.85,
        distanceKm: 1.2,
        locationUpdatedAt: '2026-12-03T17:00:00.000Z',
      },
      {
        providerId: 'b',
        lat: 6.9,
        lng: 79.88,
        distanceKm: 3.4,
        locationUpdatedAt: '2026-12-03T17:00:00.000Z',
      },
    ];
    mockQuery.mockResolvedValueOnce({ rows: providers });

    const res = await request(buildApp()).get('/matching/nearby?lat=6.9271&lng=79.8612&radiusKm=5');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ radiusKm: 5, providers });
    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain('ST_DWithin');
    expect(sql).toContain('a.is_available');
    // longitude goes first into ST_MakePoint($2, $1); radius is sent in metres
    expect(sql).toContain('ST_MakePoint($2, $1)');
    expect(params).toEqual([6.9271, 79.8612, 5000, DEFAULT_LIMIT, FRESH_MINUTES]);
  });

  it('returns 400 without touching the database when lat is missing', async () => {
    const res = await request(buildApp()).get('/matching/nearby?lng=79.86');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_coordinates');
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
