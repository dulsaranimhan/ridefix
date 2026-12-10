import { describe, expect, it } from 'vitest';
import {
  bidCount,
  mapData,
  money,
  summarizeProviders,
  type ApiBid,
  type ApiRequest,
  type ServiceRequest,
} from './admin-data';

// Small builders so each test only spells out the fields it cares about.
function apiRequest(overrides: Partial<ApiRequest> = {}): ApiRequest {
  return {
    id: 'req-1',
    driverId: 'driver-1',
    providerId: null,
    vehicleId: null,
    vehicleDescription: 'Toyota Aqua',
    serviceType: 'Flat tyre',
    problemDescription: 'Front left tyre is flat',
    locationLatitude: 6.927079,
    locationLongitude: 79.861244,
    locationAddress: 'Galle Road, Colombo 03',
    status: 'Open for bids',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function apiBid(overrides: Partial<ApiBid> = {}): ApiBid {
  return {
    id: 'bid-1',
    requestId: 'req-1',
    providerId: 'provider-a',
    providerName: 'Kasun Motors',
    priceLkr: 2500,
    etaMinutes: 15,
    note: null,
    status: 'Submitted',
    createdAt: '2026-12-01T08:05:00.000Z',
    ...overrides,
  };
}

describe('mapData', () => {
  it('puts each bid under the request it belongs to', () => {
    const requests = mapData(
      [apiRequest({ id: 'req-1' }), apiRequest({ id: 'req-2' })],
      [
        apiBid({ id: 'bid-1', requestId: 'req-1' }),
        apiBid({ id: 'bid-2', requestId: 'req-2' }),
        apiBid({ id: 'bid-3', requestId: 'req-1' }),
      ],
    );

    expect(requests.map((request) => request.bids.map((bid) => bid.id))).toEqual([
      ['bid-1', 'bid-3'],
      ['bid-2'],
    ]);
  });

  it('gives a request with no bids an empty list', () => {
    const [request] = mapData([apiRequest()], []);
    expect(request?.bids).toEqual([]);
  });

  it('copies the bid fields the dashboard shows', () => {
    const [request] = mapData([apiRequest()], [apiBid({ priceLkr: 3200, etaMinutes: 20 })]);
    expect(request?.bids[0]).toMatchObject({
      provider: 'Kasun Motors',
      providerId: 'provider-a',
      price: 3200,
      eta: 20,
      receivedAtIso: '2026-12-01T08:05:00.000Z',
    });
  });

  it('shows latitude and longitude (4 decimals) when there is no address', () => {
    const [request] = mapData([apiRequest({ locationAddress: null })], []);
    expect(request?.location).toBe('6.9271, 79.8612');
  });

  it("shows 'Not provided' when there is no vehicle", () => {
    const [request] = mapData([apiRequest({ vehicleDescription: null, vehicleId: null })], []);
    expect(request?.vehicle).toBe('Not provided');
  });

  it('falls back to the vehicle ID when there is no description', () => {
    const [request] = mapData([apiRequest({ vehicleDescription: null, vehicleId: 'veh-9' })], []);
    expect(request?.vehicle).toBe('veh-9');
  });
});

describe('money', () => {
  it('formats amounts as LKR with thousands separators', () => {
    expect(money(2500)).toBe('LKR 2,500');
    expect(money(0)).toBe('LKR 0');
  });
});

describe('bidCount', () => {
  it('adds up the bids on every request', () => {
    const requests = mapData(
      [apiRequest({ id: 'req-1' }), apiRequest({ id: 'req-2' }), apiRequest({ id: 'req-3' })],
      [
        apiBid({ id: 'bid-1', requestId: 'req-1' }),
        apiBid({ id: 'bid-2', requestId: 'req-1' }),
        apiBid({ id: 'bid-3', requestId: 'req-2' }),
      ],
    );
    expect(bidCount(requests)).toBe(3);
  });

  it('is 0 when there are no requests', () => {
    expect(bidCount([])).toBe(0);
  });
});

describe('summarizeProviders', () => {
  const requests: ServiceRequest[] = mapData(
    [apiRequest({ id: 'req-1' }), apiRequest({ id: 'req-2' })],
    [
      apiBid({
        id: 'a1',
        requestId: 'req-1',
        providerId: 'provider-a',
        providerName: 'Kasun Motors',
        priceLkr: 2000,
        status: 'Accepted',
        createdAt: '2026-12-01T08:05:00.000Z',
      }),
      apiBid({
        id: 'a2',
        requestId: 'req-2',
        providerId: 'provider-a',
        providerName: 'Kasun Motors',
        priceLkr: 3000,
        status: 'Rejected',
        createdAt: '2026-12-02T09:00:00.000Z',
      }),
      apiBid({
        id: 'b1',
        requestId: 'req-1',
        providerId: 'provider-b',
        providerName: 'Nimal Towing',
        priceLkr: 4000,
        status: 'Rejected',
        createdAt: '2026-12-01T08:06:00.000Z',
      }),
    ],
  );
  const summary = summarizeProviders(requests);

  it('makes one row per provider, most accepted bids first', () => {
    expect(summary.map((row) => row.name)).toEqual(['Kasun Motors', 'Nimal Towing']);
  });

  it('counts total and accepted bids and works out the win rate', () => {
    const kasun = summary[0]!;
    expect(kasun.totalBids).toBe(2);
    expect(kasun.acceptedBids).toBe(1);
    // The Providers page shows win rate as accepted ÷ total × 100.
    expect((kasun.acceptedBids / kasun.totalBids) * 100).toBe(50);
    expect(summary[1]!.acceptedBids).toBe(0);
  });

  it('averages the price and keeps the newest bid time', () => {
    const kasun = summary[0]!;
    expect(kasun.avgPrice).toBe(2500);
    expect(kasun.lastBidAt).toBe('2026-12-02T09:00:00.000Z');
  });

  it('returns an empty list when nobody has bid', () => {
    expect(summarizeProviders(mapData([apiRequest()], []))).toEqual([]);
  });
});
