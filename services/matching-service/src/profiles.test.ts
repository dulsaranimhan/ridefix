import jwt from 'jsonwebtoken';
import request from 'supertest';

process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.AUTH_TRANSITION = 'false';

jest.mock('./db', () => ({ pool: { query: jest.fn() } }));

import { buildApp } from './app';
import { pool } from './db';
import { parseProfileInput } from './profiles';

const mockQuery = pool.query as jest.Mock;
const PROVIDER_ID = '650e8400-e29b-41d4-a716-446655440000';
const OTHER_ID = '750e8400-e29b-41d4-a716-446655440000';
const ADMIN_ID = 'a50e8400-e29b-41d4-a716-446655440000';

function bearer(id: string, role: 'driver' | 'provider' | 'admin') {
  const token = jwt.sign({ role }, process.env.JWT_SECRET as string, {
    algorithm: 'HS256',
    issuer: 'ridefix',
    subject: id,
  });
  return `Bearer ${token}`;
}

const validBody = {
  businessName: ' Saman Motors ',
  phone: '+94 77 123 4567',
  address: 'Galle Road, Colombo 03',
  services: ['Towing Service', 'Battery Service', 'Towing Service'],
};

const profile = {
  providerId: PROVIDER_ID,
  businessName: 'Saman Motors',
  phone: '+94 77 123 4567',
  address: 'Galle Road, Colombo 03',
  services: ['Towing Service', 'Battery Service'],
  approvalStatus: 'pending',
  approvedAt: null,
};

beforeEach(() => {
  jest.resetAllMocks();
});

describe('parseProfileInput', () => {
  it('trims text and removes duplicate services', () => {
    expect(parseProfileInput(validBody)).toEqual({
      businessName: 'Saman Motors',
      phone: '+94 77 123 4567',
      address: 'Galle Road, Colombo 03',
      services: ['Towing Service', 'Battery Service'],
    });
  });

  it.each([
    ['no business name', { ...validBody, businessName: '  ' }, 'invalid_business_name'],
    ['a bad phone', { ...validBody, phone: 'abc' }, 'invalid_phone'],
    ['no services', { ...validBody, services: [] }, 'invalid_services'],
    ['an unknown service', { ...validBody, services: ['Car Wash'] }, 'invalid_services'],
  ])('refuses %s', (_label, body, code) => {
    expect(() => parseProfileInput(body)).toThrow(expect.objectContaining({ code }));
  });
});

describe('provider profile routes', () => {
  it('GET returns null when the provider has no profile', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .get(`/matching/providers/${PROVIDER_ID}/profile`)
      .set('Authorization', bearer(OTHER_ID, 'driver'));

    expect(res.status).toBe(200);
    expect(res.body.profile).toBeNull();
  });

  it('PUT lets a provider save their own profile', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [profile] });

    const res = await request(buildApp())
      .put(`/matching/providers/${PROVIDER_ID}/profile`)
      .set('Authorization', bearer(PROVIDER_ID, 'provider'))
      .send(validBody);

    expect(res.status).toBe(200);
    expect(res.body.profile).toEqual(profile);
    expect(mockQuery.mock.calls[0]?.[1]).toEqual([
      PROVIDER_ID,
      'Saman Motors',
      '+94 77 123 4567',
      'Galle Road, Colombo 03',
      ['Towing Service', 'Battery Service'],
    ]);
  });

  it("PUT refuses to edit another provider's profile", async () => {
    const res = await request(buildApp())
      .put(`/matching/providers/${PROVIDER_ID}/profile`)
      .set('Authorization', bearer(OTHER_ID, 'provider'))
      .send(validBody);

    expect(res.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('PUT returns 401 without a token', async () => {
    const res = await request(buildApp())
      .put(`/matching/providers/${PROVIDER_ID}/profile`)
      .send(validBody);

    expect(res.status).toBe(401);
  });

  it('PUT returns 400 for a bad body', async () => {
    const res = await request(buildApp())
      .put(`/matching/providers/${PROVIDER_ID}/profile`)
      .set('Authorization', bearer(PROVIDER_ID, 'provider'))
      .send({ ...validBody, services: ['Car Wash'] });

    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('admin provider routes', () => {
  it('lists providers filtered by approval status', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...profile, isAvailable: true }] });

    const res = await request(buildApp())
      .get('/matching/admin/providers?status=pending')
      .set('Authorization', bearer(ADMIN_ID, 'admin'));

    expect(res.status).toBe(200);
    expect(res.body.providers).toHaveLength(1);
    expect(mockQuery.mock.calls[0]?.[1]).toEqual(['pending']);
  });

  it('refuses a provider on the admin list', async () => {
    const res = await request(buildApp())
      .get('/matching/admin/providers')
      .set('Authorization', bearer(PROVIDER_ID, 'provider'));

    expect(res.status).toBe(403);
  });

  it('approves a provider', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...profile, approvalStatus: 'approved' }] });

    const res = await request(buildApp())
      .patch(`/matching/admin/providers/${PROVIDER_ID}/approval`)
      .set('Authorization', bearer(ADMIN_ID, 'admin'))
      .send({ status: 'approved' });

    expect(res.status).toBe(200);
    expect(res.body.profile.approvalStatus).toBe('approved');
    expect(mockQuery.mock.calls[0]?.[1]).toEqual([PROVIDER_ID, 'approved']);
  });

  it('returns 404 when the provider has no profile', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .patch(`/matching/admin/providers/${PROVIDER_ID}/approval`)
      .set('Authorization', bearer(ADMIN_ID, 'admin'))
      .send({ status: 'rejected' });

    expect(res.status).toBe(404);
  });

  it('returns 400 for an unknown approval status', async () => {
    const res = await request(buildApp())
      .patch(`/matching/admin/providers/${PROVIDER_ID}/approval`)
      .set('Authorization', bearer(ADMIN_ID, 'admin'))
      .send({ status: 'maybe' });

    expect(res.status).toBe(400);
  });
});
