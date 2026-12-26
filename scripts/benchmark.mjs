// Mide latencias p50/p95 contra el MongoDB local, en la base de tests (la vacía al empezar y al terminar).
//
// Uso:  npm run bench
//
// 1. Endpoints: peticiones HTTP reales, en serie, contra la app en un puerto libre. La primera fila es un
//    servidor HTTP vacío: lo que cuesta la petición en este equipo, sin Express ni MongoDB.
//    Se usa node:http y no fetch, que en Windows añadía unos 10 ms a cada medida.
// 2. Conexión: la misma consulta con un cliente compartido (el diseño de src/index.js) y abriendo uno por petición.

import http from 'node:http';
import os from 'node:os';
import dotenv from 'dotenv';
import { createApp } from '../src/app.js';
import { assertTestDatabaseName, connectToDatabase } from '../src/db.js';

dotenv.config({ quiet: true });

const WARMUP = 100;
const REQUESTS = 500;
const CONNECTIONS = 200;
const SEEDED_TASKS = 100;

const url = process.env.MONGO_URL;
const dbName = assertTestDatabaseName(process.env.MONGO_DB_TEST ?? 'tasks_test');

async function measure(name, iterations, run) {
  for (let i = 0; i < Math.min(WARMUP, iterations); i += 1) await run();
  const samples = [];
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    await run();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  const percentile = (p) => samples[Math.ceil((p / 100) * samples.length) - 1].toFixed(2);
  return { medición: name, n: iterations, 'p50 (ms)': percentile(50), 'p95 (ms)': percentile(95) };
}

const { client, db } = await connectToDatabase({ url, dbName });
const tasks = db.collection('tasks');
await tasks.deleteMany({});

async function listen(handler) {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return server;
}

const apiServer = await listen(createApp({ db }));
const emptyServer = await listen((req, res) => res.end('{}'));
const agent = new http.Agent({ keepAlive: true });

function call(server, method, path, expectedStatus, body) {
  return new Promise((resolve, reject) => {
    const payload = body && JSON.stringify(body);
    const headers = payload
      ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
      : {};
    const { port } = server.address();
    const request = http.request({ host: '127.0.0.1', port, method, path, agent, headers }, (response) => {
      response.resume();
      response.on('end', () => {
        if (response.statusCode === expectedStatus) resolve();
        else reject(new Error(`${method} ${path}: ${response.statusCode} en lugar de ${expectedStatus}`));
      });
    });
    request.on('error', reject);
    request.end(payload);
  });
}
const callApi = (...args) => call(apiServer, ...args);

try {
  const { version } = await db.admin().serverInfo();
  console.log(`Node ${process.version}, MongoDB ${version}, ${os.type()} ${os.release()}, ${os.cpus()[0].model}`);

  const now = new Date();
  await tasks.insertMany(Array.from({ length: SEEDED_TASKS }, (_, i) => ({
    title: `Tarea ${i}`, description: '', completed: i % 2 === 0, createdAt: now, updatedAt: now,
  })));
  const { _id } = await tasks.findOne();

  const endpoints = [
    await measure('Servidor HTTP vacío', REQUESTS, () => call(emptyServer, 'GET', '/', 200)),
    await measure('GET /health', REQUESTS, () => callApi('GET', '/health', 200)),
    await measure(`GET /tasks (${SEEDED_TASKS} tareas)`, REQUESTS, () => callApi('GET', '/tasks', 200)),
    await measure('GET /tasks/:id', REQUESTS, () => callApi('GET', `/tasks/${_id}`, 200)),
    await measure('PUT /tasks/:id', REQUESTS, () => callApi('PUT', `/tasks/${_id}`, 200, { completed: true })),
    await measure('POST /tasks', REQUESTS, () => callApi('POST', '/tasks', 201, { title: 'Benchmark' })),
  ];
  // El warmup de DELETE también borra, así que hacen falta WARMUP + REQUESTS tareas.
  const ids = (await tasks.find().limit(WARMUP + REQUESTS).project({ _id: 1 }).toArray()).map((task) => task._id);
  endpoints.push(await measure('DELETE /tasks/:id', REQUESTS, () => callApi('DELETE', `/tasks/${ids.pop()}`, 200)));
  console.table(endpoints);

  await tasks.replaceOne({ _id }, { title: 'Conexión' }, { upsert: true });
  console.table([
    await measure('Cliente compartido', CONNECTIONS, () => tasks.findOne({ _id })),
    await measure('Un cliente por petición', CONNECTIONS, async () => {
      const connection = await connectToDatabase({ url, dbName });
      await connection.db.collection('tasks').findOne({ _id });
      await connection.client.close();
    }),
  ]);
} finally {
  await tasks.deleteMany({});
  agent.destroy();
  apiServer.close();
  emptyServer.close();
  await client.close();
}
