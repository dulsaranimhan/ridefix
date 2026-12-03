import request from 'supertest';
import { buildApp } from './app';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;

describe('GET /matching/stats', () => {
  it('counts providers who are online now', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ onlineProviders: 3 }] });
    const res = await request(buildApp()).get('/matching/stats');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ onlineProviders: 3 });
    expect(mockQuery.mock.calls[0][0]).toContain('WHERE is_available');
  });
});
