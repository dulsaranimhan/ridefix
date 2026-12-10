// Pure data helpers for the admin dashboard: no React, no network, so they are easy to unit test.

export type RequestStatus =
  | 'Created'
  | 'Matching'
  | 'Open for bids'
  | 'Awaiting payment'
  | 'Booked'
  | 'On the way'
  | 'In progress'
  | 'Completed'
  | 'Cancelled'
  | 'Expired'
  | 'Disputed';
export type BidStatus = 'Submitted' | 'Accepted' | 'Rejected' | 'Expired' | 'Withdrawn';

export type Bid = {
  id: string;
  provider: string;
  price: number;
  eta: number;
  receivedAt: string;
  receivedAtIso: string;
  status: BidStatus;
  providerId: string;
  note: string | null;
};

export type ServiceRequest = {
  id: string;
  customer: string;
  service: string;
  vehicle: string;
  location: string;
  description: string;
  createdAt: string;
  createdAtIso: string;
  status: RequestStatus;
  bids: Bid[];
  driverId: string;
};

export type ApiRequest = {
  id: string;
  driverId: string;
  providerId: string | null;
  vehicleId: string | null;
  vehicleDescription: string | null;
  serviceType: string;
  problemDescription: string;
  locationLatitude: number;
  locationLongitude: number;
  locationAddress: string | null;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
};
export type ApiBid = {
  id: string;
  requestId: string;
  providerId: string;
  providerName: string;
  priceLkr: number;
  etaMinutes: number;
  note: string | null;
  status: BidStatus;
  createdAt: string;
};

/** One row of the Providers page. */
export type ProviderSummary = {
  providerId: string;
  name: string;
  totalBids: number;
  acceptedBids: number;
  avgPrice: number;
  lastBidAt: string;
};

export function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

/** Turns the API's requests and bids into the rows the dashboard shows, with each bid under its request. */
export function mapData(apiRequests: ApiRequest[], apiBids: ApiBid[]): ServiceRequest[] {
  const bidsByRequest = new Map<string, Bid[]>();
  for (const bid of apiBids) {
    const bids = bidsByRequest.get(bid.requestId) ?? [];
    bids.push({
      id: bid.id,
      provider: bid.providerName,
      providerId: bid.providerId,
      price: Number(bid.priceLkr),
      eta: bid.etaMinutes,
      receivedAt: formatDate(bid.createdAt),
      receivedAtIso: bid.createdAt,
      status: bid.status,
      note: bid.note,
    });
    bidsByRequest.set(bid.requestId, bids);
  }
  return apiRequests.map((request) => ({
    id: request.id,
    customer: request.driverId,
    driverId: request.driverId,
    service: request.serviceType,
    vehicle: request.vehicleDescription || request.vehicleId || 'Not provided',
    location:
      request.locationAddress ||
      `${request.locationLatitude.toFixed(4)}, ${request.locationLongitude.toFixed(4)}`,
    description: request.problemDescription,
    createdAt: formatDate(request.createdAt),
    createdAtIso: request.createdAt,
    status: request.status,
    bids: bidsByRequest.get(request.id) ?? [],
  }));
}

export const money = (value: number) => `LKR ${value.toLocaleString('en-LK')}`;

export function bidCount(requests: ServiceRequest[]) {
  return requests.reduce((total, request) => total + request.bids.length, 0);
}

/** One summary per provider from every bid on every request, most accepted bids first. */
export function summarizeProviders(requests: ServiceRequest[]): ProviderSummary[] {
  const byProvider = new Map<string, ProviderSummary & { totalPrice: number }>();
  for (const request of requests) {
    for (const bid of request.bids) {
      const row = byProvider.get(bid.providerId) ?? {
        providerId: bid.providerId,
        name: bid.provider,
        totalBids: 0,
        acceptedBids: 0,
        avgPrice: 0,
        lastBidAt: bid.receivedAtIso,
        totalPrice: 0,
      };
      row.totalBids += 1;
      if (bid.status === 'Accepted') row.acceptedBids += 1;
      row.totalPrice += bid.price;
      // ISO dates sort correctly as text, so the larger string is the newer bid.
      if (bid.receivedAtIso > row.lastBidAt) row.lastBidAt = bid.receivedAtIso;
      byProvider.set(bid.providerId, row);
    }
  }

  return [...byProvider.values()]
    .map(({ totalPrice, ...row }): ProviderSummary => ({
      ...row,
      avgPrice: totalPrice / row.totalBids,
    }))
    .sort(
      (a, b) =>
        b.acceptedBids - a.acceptedBids ||
        b.totalBids - a.totalBids ||
        a.name.localeCompare(b.name),
    );
}
