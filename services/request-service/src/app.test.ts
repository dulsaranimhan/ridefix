import request from 'supertest';
import { signUserToken, type UserRole } from '@ridefix/service-kit';
import { buildApp, SERVICE_NAME } from './app';

process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
const DRIVER = '550e8400-e29b-41d4-a716-446655440000';
const OTHER_DRIVER = '550e8400-e29b-41d4-a716-446655440001';
const PROVIDER = '750e8400-e29b-41d4-a716-446655440000';
const ADMIN = '850e8400-e29b-41d4-a716-446655440000';

/** Authorization header for a signed-in user with this role. */
function as(role: UserRole, id: string) {
  return { Authorization: `Bearer ${signUserToken({ id, role }, process.env.JWT_SECRET as string)}` };
}
const driver = as('driver', DRIVER);
const provider = as('provider', PROVIDER);
const admin = as('admin', ADMIN);

jest.mock('./db', () => ({
  pool: {
    query: jest.fn(),
  },
}));

import { pool } from './db';

const mockQuery = pool.query as jest.Mock;

const validRequest = {
  vehicleId: null,
  serviceType: 'Roadside Assistance',
  problemDescription: 'Car battery is not starting',
  locationLatitude: 6.0535,
  locationLongitude: 80.221,
  locationAddress: 'Galle, Sri Lanka',
};

describe(SERVICE_NAME, () => {
  beforeEach(() => {
    // reset (not clear) so a queued mock result cannot leak into the next test
    jest.resetAllMocks();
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

    const res = await request(buildApp()).post('/requests').set(driver).send(validRequest);

    expect(res.status).toBe(201);
    expect(res.body.request.status).toBe('Created');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1]).toEqual([
      DRIVER,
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
      .set(driver)
      .send({ ...validRequest, serviceType: 'Unknown Service' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_service_type');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects invalid coordinates', async () => {
    const res = await request(buildApp())
      .post('/requests')
      .set(driver)
      .send({ ...validRequest, locationLatitude: 120 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_location_latitude');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects a request without a login token', async () => {
    const res = await request(buildApp()).post('/requests').send(validRequest);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('missing_token');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects a forged token', async () => {
    const forged = signUserToken({ id: DRIVER, role: 'driver' }, 'a-different-secret-of-32-characters!!');
    const res = await request(buildApp())
      .post('/requests')
      .set({ Authorization: `Bearer ${forged}` })
      .send(validRequest);

    expect(res.status).toBe(401);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('only lets drivers create requests', async () => {
    const res = await request(buildApp()).post('/requests').set(provider).send(validRequest);

    expect(res.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('ignores a driverId in the body and uses the signed-in driver', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'x', status: 'Open for bids' }] });

    await request(buildApp())
      .post('/requests')
      .set(driver)
      .send({ ...validRequest, driverId: OTHER_DRIVER });

    expect(mockQuery.mock.calls[0][1][0]).toBe(DRIVER);
  });

  it('GET /requests/:id returns a request', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Created' }],
    });

    const res = await request(buildApp())
      .get('/requests/650e8400-e29b-41d4-a716-446655440000')
      .set(driver);

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('Created');
  });

  it('GET /requests/:id returns 404 when not found', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .get('/requests/650e8400-e29b-41d4-a716-446655440000')
      .set(driver);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('request_not_found');
  });

  it('GET /requests lists a driver’s requests', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Created' }],
    });

    const res = await request(buildApp()).get(`/requests?driverId=${OTHER_DRIVER}`).set(driver);

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    // The query value is ignored: a driver only ever sees their own requests.
    expect(mockQuery.mock.calls[0][1]).toEqual([DRIVER]);
  });

  it('GET /requests/admin lists recent requests for an admin', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: '650e8400-e29b-41d4-a716-446655440000' }] });

    const res = await request(buildApp()).get('/requests/admin').set(admin);

    expect(res.status).toBe(200);
    expect(res.body.requests).toHaveLength(1);
    expect(mockQuery.mock.calls[0][0]).toContain('LIMIT 500');
  });

  it('refuses the admin request list to drivers and providers', async () => {
    for (const user of [driver, provider]) {
      const res = await request(buildApp()).get('/requests/admin').set(user);
      expect(res.status).toBe(403);
    }
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('lets a provider read open requests', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await request(buildApp()).get('/requests/open').set(provider);
    expect(res.status).toBe(200);
  });

  it('lets an admin cancel any request', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'x', status: 'Cancelled' }] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(admin);

    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls[0][1][2]).toBeNull();
  });

  it('hides another driver’s request from cancel', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Open for bids', driverId: OTHER_DRIVER }] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(404);
  });

  it('POST /requests/:id/cancel cancels an eligible request', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: '650e8400-e29b-41d4-a716-446655440000', status: 'Cancelled' }],
    });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(200);
    expect(res.body.request.status).toBe('Cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][1][0]).toBe('650e8400-e29b-41d4-a716-446655440000');
    expect(mockQuery.mock.calls[0][1][1]).toContain('Created');
  });

  it('POST /requests/:id/cancel returns 404 when request does not exist', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('request_not_found');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a request cannot be cancelled', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Cancelled', driverId: DRIVER }] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a completed request is cancelled', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Completed', driverId: DRIVER }] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });

  it('returns 409 when a concurrent status change makes cancellation ineligible', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ status: 'Completed', driverId: DRIVER }] });

    const res = await request(buildApp())
      .post('/requests/650e8400-e29b-41d4-a716-446655440000/cancel')
      .set(driver);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('request_cannot_be_cancelled');
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });
});
