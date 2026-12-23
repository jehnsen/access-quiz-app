import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { readConfig } from './config';
import { loadPacks } from './packs';
import { ProfileStore } from './profile-store';
import { attachRealtime } from './realtime';

const dev = process.argv.includes('--dev');
// Set before Next.js loads, because React picks its build from it.
Object.assign(process.env, { NODE_ENV: dev ? 'development' : 'production' });
if (existsSync('.env')) process.loadEnvFile('.env');

const config = readConfig(process.env);
const packs = await loadPacks(path.join(process.cwd(), 'data', 'packs'));
const profiles = openProfiles(config.DATABASE_PATH);

function openProfiles(file: string): ProfileStore {
  try {
    return new ProfileStore(file);
  } catch (error) {
    // Most often a container whose storage folder is missing or not writable.
    console.error(`Cannot open the player database at ${path.resolve(file)}. Check that the folder exists and is writable.`);
    throw error;
  }
}

const httpServer = createServer();
const { default: next } = await import('next');
const app = next({ dev, httpServer, hostname: config.HOST, port: config.PORT });
await app.prepare();
const handlePage = app.getRequestHandler();

httpServer.on('request', (request, response) => {
  if (request.url === '/health') {
    void realtime.service.roomCount().then((rooms) => {
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      response.end(
        JSON.stringify({
          status: 'ok',
          uptimeSeconds: Math.round(process.uptime()),
          rooms,
          connections: realtime.io.engine.clientsCount,
        }),
      );
    });
    return;
  }
  void handlePage(request, response);
});

// Attached after the page handler so Socket.IO can take its own path first.
const realtime = attachRealtime(httpServer, {
  packs,
  profiles,
  maxRooms: config.MAX_ROOMS,
  maxPlayersPerRoom: config.MAX_PLAYERS_PER_ROOM,
  allowedOrigins: config.ALLOWED_ORIGINS,
});

httpServer.listen(config.PORT, config.HOST, () => {
  const host = config.HOST === '0.0.0.0' ? 'localhost' : config.HOST;
  console.log(`QuizGC is running at http://${host}:${config.PORT} (${dev ? 'development' : 'production'})`);
});

let stopping = false;
async function shutDown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, closing connections.`);
  // Do not let one stuck connection hold up a deploy.
  setTimeout(() => process.exit(0), 5_000).unref();
  await realtime.close();
  await app.close();
  profiles.close();
  process.exit(0);
}
process.on('SIGTERM', () => void shutDown('SIGTERM'));
process.on('SIGINT', () => void shutDown('SIGINT'));
