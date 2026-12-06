import { saveLocation } from './locations';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;

describe('saveLocation', () => {
  it('upserts one row per provider with longitude before latitude', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await saveLocation({
      providerId: '22222222-2222-4222-8222-222222222222',
      requestId: '33333333-3333-4333-8333-333333333333',
      lat: 6.9271,
      lng: 79.8612,
      at: '2026-12-03T17:00:00.000Z',
    });

    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain('ON CONFLICT (provider_id) DO UPDATE');
    expect(sql).toContain('ST_MakePoint($4, $3)');
    expect(params).toEqual([
      '22222222-2222-4222-8222-222222222222',
      '33333333-3333-4333-8333-333333333333',
      6.9271,
      79.8612,
      null,
      null,
      '2026-12-03T17:00:00.000Z',
    ]);
  });
});
