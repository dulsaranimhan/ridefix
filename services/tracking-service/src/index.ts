import { createServer } from 'node:http';
import { readPort } from '@ridefix/service-kit';
import { buildApp, SERVICE_NAME } from './app';
import { pool } from './db';
import { saveLocation } from './locations';
import { applyMigrations } from './migrate';
import { canWatchRequest } from './request-access';
import { attachSocketServer } from './socket';

const port = readPort('TRACKING_SERVICE_PORT', 4004);

void applyMigrations()
  .then(() => {
    const httpServer = createServer(buildApp());
    attachSocketServer(httpServer, { onLocation: saveLocation, canWatch: canWatchRequest });
    httpServer.listen(port, () => {
      console.log(`[${SERVICE_NAME}] HTTP + Socket.IO listening on http://localhost:${port}`);
    });
  })
  .catch(async (error: unknown) => {
    console.error(`[${SERVICE_NAME}] database migration failed`, error);
    await pool.end();
    process.exitCode = 1;
  });
