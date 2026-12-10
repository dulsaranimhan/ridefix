import { createServiceApp, HttpError } from '@ridefix/service-kit';
import { isUuid } from './location';
import { findLocation } from './locations';

export const SERVICE_NAME = 'tracking-service';

// HTTP side of Tracking. Live updates themselves go over Socket.IO (socket.ts).
export function buildApp() {
  return createServiceApp({ name: SERVICE_NAME }, (app) => {
    // Last known location, e.g. to draw the provider before the first live update arrives.
    app.get('/tracking/providers/:providerId/location', async (req, res) => {
      const { providerId } = req.params;
      if (!isUuid(providerId)) {
        throw new HttpError(400, 'invalid_provider_id', 'A valid provider ID UUID is required');
      }
      const location = await findLocation(providerId);
      if (!location) {
        throw new HttpError(
          404,
          'location_not_found',
          'This provider has not shared a location yet',
        );
      }
      res.json({ location });
    });
  });
}
