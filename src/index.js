import dotenv from 'dotenv';
import { createApp } from './app.js';
import { connectToDatabase } from './db.js';

dotenv.config({ quiet: true });

const port = Number(process.env.PORT ?? 3001);
// Sin host, Node escucha en todas las interfaces y la API, que no tiene autenticación, quedaría abierta a la red.
// Con ||, un HOST vacío también vuelve al valor seguro.
const host = process.env.HOST || '127.0.0.1';

async function start() {
  const { client, db } = await connectToDatabase({
    url: process.env.MONGO_URL,
    dbName: process.env.MONGO_DB ?? 'tasks_db',
  });

  const server = createApp({ db }).listen(port, host, () => {
    console.log(`API en http://${host}:${port} (documentación en /docs/, base "${db.databaseName}")`);
  });

  server.on('error', async (error) => {
    console.error(`No se pudo escuchar en ${host}:${port}: ${error.message}`);
    await client.close();
    process.exit(1);
  });

  // Primero se dejan terminar las peticiones en curso y después se cierra MongoDB.
  let isShuttingDown = false;
  const shutdown = (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`${signal} recibido: cerrando…`);
    server.close(async () => {
      await client.close();
      console.log('Servidor y conexión a MongoDB cerrados');
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error(`No se pudo arrancar la API: ${error.message}`);
  process.exit(1);
});
