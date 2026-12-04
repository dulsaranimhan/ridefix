import jwt from 'jsonwebtoken';
import request from 'supertest';
import { buildApp, SERVICE_NAME } from './app';

jest.mock('./matching-client', () => ({ matchNearbyProviders: jest.fn().mockResolvedValue(2) }));

jest.mock('./db', () => ({
  pool: {
    query: jest.fn(),
  },
}));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;

const validRequest = {
  driverId: '550e8400-e29b-41d4-a716-446655440000',
  vehicleId: null,
  serviceType: 'Roadside Assistance',
  problemDescription: 'Car battery is not starting',
  locationLatitude: 6.0535,
  locationLongitude: 80.221,
  locationAddress: 'Galle, Sri Lanka',
};

describe(`${SERVICE_NAME} in AUTH_TRANSITION mode (no token, IDs sent by the app)`, () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_TRANSITION = 'true';
  });

  it('GET /health returns ok', async () => {
    const res = await request(buildApp()).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      service: SERVICE_NAME,
    });
  });

  it('POST /requests creates a request', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: '650e8400-e29b-41d4-a716-446655440000',
          ...validRequest,
          status: 'Created',
        },
      ],
    });

    const res = await request(buildApp()).post('/requests').send(validRequest);

    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe('Created');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1]).toEqual([
      validRequest.driverId,
      null,
      null,
      validRequest.serviceType,
      validRequest.problemDescription,
      validRequest.locationLatitude,
      validRequest.locationLongitude,
      validRequest.locationAddress,
    ]);
  });

  it('rejects an invalid service type', async () => {
    const res = await request(buildApp())
      .post('/requests')
      .send({ ...validRequest, serviceType: 'Unknown Service' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_service_type');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects invalid coordinates', async () => {
    const res = await request(buildApp())
      .post('/requests')
      .send({ ...validRequest, locationLatitude: 120 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_location_latitude');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects a missing driver ID', async () => {
    const { driverId: _driverId, ...body } = validRequest;

    const res = await request(buildApp()).post('/requests').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_driver_id');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('GET /requests/:id returns a request', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Created' }],
    });

    const res = await request(buildApp()).get('/requests/650e8400-e29b-41d4-a716-446655440000');

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('Created');
  });

  it('GET /requests/:id returns 404 when not found', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp()).get('/requests/650e8400-e29b-41d4-a716-446655440000');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('request_not_found');
  });

  it('GET /requests lists a driver’s requests', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Created' }],
    });

    const res = await request(buildApp()).get(
      '/requests?driverId=550e8400-e29b-41d4-a716-446655440000',
    );

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
  });

  it('POST /requests/:id/cancel cancels an eligible request', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Cancelled' }],
    });

    const res = await request(buildApp()).post(
      '/requests/650e8400-e29b-41d4-a716-446655440000/cancel',
    );

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('Cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1][0]).toBe('650e8400-e29b-41d4-a716-446655440000');
    expect(mockQuery.mock.calls[0][1][1]).toContain('Created');
  });

  it('POST /requests/:id/cancel returns 404 when request does not exist', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp()).post(
      '/requests/650e8400-e29b-41d4-a716-446655440000/cancel',
    );

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('request_not_found');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a request cannot be cancelled', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Cancelled' }] });

    const res = await request(buildApp()).post(
      '/requests/650e8400-e29b-41d4-a716-446655440000/cancel',
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a completed request is cancelled', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Completed' }] });

    const res = await request(buildApp()).post(
      '/requests/650e8400-e29b-41d4-a716-446655440000/cancel',
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a concurrent status change makes cancellation ineligible', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Completed' }] });

    const res = await request(buildApp()).post(
      '/requests/650e8400-e29b-41d4-a716-446655440000/cancel',
    );

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });
});

const JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
const DRIVER_ID = validRequest.driverId;
const OTHER_DRIVER_ID = '750e8400-e29b-41d4-a716-446655440000';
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

describe(`${SERVICE_NAME} with login tokens`, () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.AUTH_TRANSITION;
    process.env.JWT_SECRET = JWT_SECRET;
  });

  it('refuses a request without a token', async () => {
    const res = await request(buildApp()).post('/requests').send(validRequest);

    expect(res.status).toBe(401);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('keeps /health public', async () => {
    const res = await request(buildApp()).get('/health');
    expect(res.status).toBe(200);
  });

  it('GET /requests/admin lists recent requests for an admin', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'Open for bids' }] });

    const res = await request(buildApp())
      .get('/requests/admin')
      .set('Authorization', bearer('950e8400-e29b-41d4-a716-446655440000', 'admin'));

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    expect(mockQuery.mock.calls[0][0]).toContain('LIMIT 500');
  });

  it('GET /requests/admin refuses a driver or provider', async () => {
    for (const [id, role] of [
      [DRIVER_ID, 'driver'],
      [PROVIDER_ID, 'provider'],
    ] as const) {
      const res = await request(buildApp())
        .get('/requests/admin')
        .set('Authorization', bearer(id, role));
      expect(res.status).toBe(403);
    }
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('creates a request for the driver in the token', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'Open for bids' }] });
    const { driverId: _driverId, ...body } = validRequest;

    const res = await request(buildApp())
      .post('/requests')
      .set('Authorization', bearer(DRIVER_ID, 'driver'))
      .send(body);

    expect(res.status).toBe(201);
    expect(mockQuery.mock.calls[0][1][0]).toBe(DRIVER_ID);
  });

  it('refuses a driverId that is not the signed-in driver', async () => {
    const res = await request(buildApp())
      .post('/requests')
      .set('Authorization', bearer(OTHER_DRIVER_ID, 'driver'))
      .send(validRequest);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('user_mismatch');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('refuses a provider creating a request', async () => {
    const res = await request(buildApp())
      .post('/requests')
      .set('Authorization', bearer(PROVIDER_ID, 'provider'))
      .send(validRequest);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden_role');
  });

  it('lists only the signed-in driver’s requests', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .get('/requests')
      .set('Authorization', bearer(DRIVER_ID, 'driver'));

    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls[0][1]).toEqual([DRIVER_ID]);
  });

  it('shows open requests to providers but not to drivers', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const provider = await request(buildApp())
      .get('/requests/open')
      .set('Authorization', bearer(PROVIDER_ID, 'provider'));
    const driver = await request(buildApp())
      .get('/requests/open')
      .set('Authorization', bearer(DRIVER_ID, 'driver'));

    expect(provider.status).toBe(200);
    expect(driver.status).toBe(403);
  });

  it('lists a provider’s assigned jobs from the token', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .get('/requests/assigned')
      .set('Authorization', bearer(PROVIDER_ID, 'provider'));

    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls[0][1][0]).toBe(PROVIDER_ID);
  });

  it('cancels only the driver’s own request', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'Cancelled' }] });

    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/cancel`)
      .set('Authorization', bearer(DRIVER_ID, 'driver'));

    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls[0][1][2]).toBe(DRIVER_ID);
  });

  it('returns 403 when a driver cancels someone else’s request', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Open for bids', driverId: DRIVER_ID }] });

    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/cancel`)
      .set('Authorization', bearer(OTHER_DRIVER_ID, 'driver'));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('not_request_owner');
  });

  it('books a request only for the driver who owns it', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ driverId: DRIVER_ID }] });

    const res = await request(buildApp())
      .post(`/requests/${REQUEST_ID}/accept`)
      .set('Authorization', bearer(OTHER_DRIVER_ID, 'driver'))
      .send({ providerId: PROVIDER_ID });

    expect(res.status).toBe(403);
    expect(mockQuery.mock.calls[0][1]).toEqual([REQUEST_ID, PROVIDER_ID, OTHER_DRIVER_ID]);
  });

  it('lets a provider move only their own job forward', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: REQUEST_ID, status: 'On the way' }] });

    const res = await request(buildApp())
      .patch(`/requests/${REQUEST_ID}/status`)
      .set('Authorization', bearer(PROVIDER_ID, 'provider'))
      .send({ status: 'On the way' });

    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls[0][1][1]).toBe(PROVIDER_ID);
  });
});
