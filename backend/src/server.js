import http from 'node:http';
import { createApp } from './app.js';
import { ensureFirstAdmin } from './config/adminSeed.js';
import { env } from './config/env.js';
import { attachSocketServer } from './realtime/socketServer.js';

async function start() {
  try {
    const adminResult = await ensureFirstAdmin();
    if (adminResult.created) {
      console.log(`Initial admin ensured for ${adminResult.email}`);
    }
  } catch (err) {
    console.warn('Admin bootstrap skipped:', err.message);
  }

  const app = createApp();
  const server = http.createServer(app);
  attachSocketServer(server);

  server.listen(env.serverPort, () => {
    console.log(`PawConnect Express backend listening on http://localhost:${env.serverPort}`);
  });
}

void start();
