import { canWatchRequest } from './request-access';

const driver = { id: '11111111-1111-4111-8111-111111111111', role: 'driver' as const };
const provider = { id: '22222222-2222-4222-8222-222222222222', role: 'provider' as const };
const requestId = '33333333-3333-4333-8333-333333333333';

function mockRequest(body: unknown, status = 200) {
  return jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: status === 200,
    status,
    json: async () => body,
  } as Response);
}

describe('canWatchRequest', () => {
  afterEach(() => jest.restoreAllMocks());

  it('lets the request’s driver and provider watch, and sends the token on', async () => {
    const fetchMock = mockRequest({ request: { driverId: driver.id, providerId: provider.id } });
    expect(await canWatchRequest(driver, requestId, 'abc')).toBe(true);
    expect(await canWatchRequest(provider, requestId)).toBe(true);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: 'Bearer abc' });
  });

  it('refuses anyone else, an unknown request, or an unreachable Request Service', async () => {
    mockRequest({ request: { driverId: 'someone-else', providerId: null } });
    expect(await canWatchRequest(driver, requestId)).toBe(false);
    mockRequest({}, 404);
    expect(await canWatchRequest(driver, requestId)).toBe(false);
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('down'));
    expect(await canWatchRequest(driver, requestId)).toBe(false);
  });

  it('always lets admins watch', async () => {
    expect(await canWatchRequest({ id: driver.id, role: 'admin' }, requestId)).toBe(true);
  });
});
