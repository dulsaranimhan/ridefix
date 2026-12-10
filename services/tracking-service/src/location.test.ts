import { parseLocation } from './location';

const requestId = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

describe('parseLocation', () => {
  it('accepts a valid Colombo location', () => {
    const result = parseLocation({ requestId, lat: 6.9271, lng: 79.8612, heading: 90, speed: 12 });
    expect(result).toEqual({
      ok: true,
      value: { requestId, lat: 6.9271, lng: 79.8612, heading: 90, speed: 12 },
    });
  });

  it('accepts a location without a requestId (online, no job yet)', () => {
    expect(parseLocation({ lat: 6.9271, lng: 79.8612 })).toEqual({
      ok: true,
      value: {
        requestId: undefined,
        lat: 6.9271,
        lng: 79.8612,
        heading: undefined,
        speed: undefined,
      },
    });
  });

  it.each([
    [null, 'invalid_payload'],
    [{ requestId: 'abc', lat: 6.9, lng: 79.8 }, 'invalid_request_id'],
    [{ requestId, lat: 91, lng: 79.8 }, 'invalid_lat'],
    [{ requestId, lat: 6.9, lng: '79.8' }, 'invalid_lng'],
    [{ requestId, lat: 6.9, lng: 79.8, heading: 400 }, 'invalid_heading'],
    [{ requestId, lat: 6.9, lng: 79.8, speed: -1 }, 'invalid_speed'],
  ])('rejects %j with %s', (input, error) => {
    expect(parseLocation(input)).toEqual({ ok: false, error });
  });
});
