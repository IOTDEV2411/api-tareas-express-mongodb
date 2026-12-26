import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import { jest } from '@jest/globals';
import dotenv from 'dotenv';
import request from 'supertest';
import { createApp } from '../app.js';
import { assertTestDatabaseName, connectToDatabase, createMongoClient } from '../db.js';

dotenv.config({ quiet: true });

const specPath = fileURLToPath(new URL('../../openapi.yaml', import.meta.url));
const MISSING_ID = 'ffffffffffffffffffffffff';
const DOCUMENTATION_ROUTES = ['GET /openapi.json'];

let client;
let db;
let app;
let spec;

beforeAll(async () => {
  spec = await SwaggerParser.validate(specPath); // valida y sustituye cada $ref por su contenido
  const dbName = assertTestDatabaseName(process.env.MONGO_DB_TEST ?? 'tasks_test');
  ({ client, db } = await connectToDatabase({ url: process.env.MONGO_URL, dbName }));
  app = createApp({ db });
});

beforeEach(async () => {
  assertTestDatabaseName(db.databaseName);
  await db.collection('tasks').deleteMany({});
});

afterAll(async () => {
  await client?.close();
});

// Comprueba un payload contra el subconjunto de JSON Schema que usa openapi.yaml.
function expectToMatchSchema(value, schema) {
  if (schema.type === 'array') {
    expect(Array.isArray(value)).toBe(true);
    value.forEach((item) => expectToMatchSchema(item, schema.items));
  } else if (schema.type === 'object') {
    expect(Object.keys(value)).toEqual(expect.arrayContaining(schema.required ?? []));
    for (const [name, propertyValue] of Object.entries(value)) {
      expect(schema.properties).toHaveProperty(name); // nada sin documentar
      expectToMatchSchema(propertyValue, schema.properties[name]);
    }
  } else {
    expect(typeof value).toBe(schema.type);
    if (schema.enum) expect(schema.enum).toContain(value);
    if (schema.pattern) expect(value).toMatch(new RegExp(schema.pattern));
    if (schema.format === 'date-time') expect(new Date(value).toISOString()).toBe(value);
  }
}

test('openapi.yaml es OpenAPI 3.0.3 y apunta a la API local', () => {
  expect(spec.openapi).toBe('3.0.3');
  expect(spec.servers[0].url).toBe('http://127.0.0.1:3001');
  expect(spec.tags.map((tag) => tag.name)).toEqual(['Health', 'Tasks']);
});

test('las operaciones declaradas son exactamente las rutas de Express', () => {
  const declared = Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.keys(item)
      .filter((key) => key !== 'parameters')
      .map((method) => `${method.toUpperCase()} ${path}`));

  const implemented = app._router.stack
    .filter((layer) => layer.route)
    .flatMap(({ route }) =>
      Object.keys(route.methods).map(
        (method) => `${method.toUpperCase()} ${route.path.replace(/:(\w+)/g, '{$1}')}`,
      ))
    .filter((route) => !DOCUMENTATION_ROUTES.includes(route));

  expect(declared).toHaveLength(6);
  expect(implemented.sort()).toEqual(declared.sort());
});

describe('las respuestas reales cumplen el contrato', () => {
  let unreachableClient;
  let unavailableApp;

  beforeAll(() => {
    unreachableClient = createMongoClient('mongodb://127.0.0.1:1', { serverSelectionTimeoutMS: 200 });
    unavailableApp = createApp({ db: unreachableClient.db('tasks_test') });
  });

  afterAll(() => unreachableClient.close());

  test('todos los códigos declarados en las 6 operaciones se producen con su esquema', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { body: task } = await request(app).post('/tasks').send({ title: 'Contrato' });
    const byId = `/tasks/${task._id}`;
    const missing = `/tasks/${MISSING_ID}`;
    const changes = { completed: true };

    // [método, ruta en openapi.yaml, código, petición real]; DELETE con éxito va al final.
    const cases = [
      ['get', '/health', 200, request(app).get('/health')],
      ['get', '/health', 503, request(unavailableApp).get('/health')],
      ['get', '/tasks', 200, request(app).get('/tasks')],
      ['get', '/tasks', 400, request(app).get('/tasks?completed=si')],
      ['get', '/tasks', 500, request(unavailableApp).get('/tasks')],
      ['post', '/tasks', 201, request(app).post('/tasks').send({ title: 'Otra' })],
      ['post', '/tasks', 400, request(app).post('/tasks').send({})],
      ['post', '/tasks', 500, request(unavailableApp).post('/tasks').send({ title: 'Otra' })],
      ['get', '/tasks/{id}', 200, request(app).get(byId)],
      ['get', '/tasks/{id}', 400, request(app).get('/tasks/123')],
      ['get', '/tasks/{id}', 404, request(app).get(missing)],
      ['get', '/tasks/{id}', 500, request(unavailableApp).get(byId)],
      ['put', '/tasks/{id}', 200, request(app).put(byId).send(changes)],
      ['put', '/tasks/{id}', 400, request(app).put(byId).send({})],
      ['put', '/tasks/{id}', 404, request(app).put(missing).send(changes)],
      ['put', '/tasks/{id}', 500, request(unavailableApp).put(byId).send(changes)],
      ['delete', '/tasks/{id}', 400, request(app).delete('/tasks/123')],
      ['delete', '/tasks/{id}', 404, request(app).delete(missing)],
      ['delete', '/tasks/{id}', 500, request(unavailableApp).delete(byId)],
      ['delete', '/tasks/{id}', 200, request(app).delete(byId)],
    ];

    const covered = new Set();
    for (const [method, path, status, pendingRequest] of cases) {
      const response = await pendingRequest;
      const label = `${method} ${path} ${status}`;
      expect(`${method} ${path} ${response.status}`).toBe(label);

      const documented = spec.paths[path][method].responses[status];
      expectToMatchSchema(response.body, documented.content['application/json'].schema);
      for (const header of Object.keys(documented.headers ?? {})) {
        expect(response.headers).toHaveProperty(header.toLowerCase());
      }
      covered.add(label);
    }
    logged.mockRestore();

    const declared = Object.entries(spec.paths).flatMap(([path, item]) =>
      Object.entries(item)
        .filter(([key]) => key !== 'parameters')
        .flatMap(([method, operation]) =>
          Object.keys(operation.responses).map((status) => `${method} ${path} ${status}`)));
    expect([...covered].sort()).toEqual(declared.sort());
  });
});

describe('documentación servida por la API', () => {
  test('GET /openapi.json devuelve la especificación completa', async () => {
    const response = await request(app).get('/openapi.json');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(await SwaggerParser.parse(specPath));
  });

  test('GET /docs/ sirve Swagger UI en HTML', async () => {
    const response = await request(app).get('/docs/');
    expect(response.status).toBe(200);
    expect(response.type).toBe('text/html');
    expect(response.text).toContain('swagger-ui');
  });

  test('GET /docs redirige con 301 a /docs/', async () => {
    const response = await request(app).get('/docs');
    expect(response.status).toBe(301);
    expect(response.headers.location).toBe('/docs/');
  });
});
