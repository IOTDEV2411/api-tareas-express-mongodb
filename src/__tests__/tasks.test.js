import { setTimeout as wait } from 'node:timers/promises';
import { jest } from '@jest/globals';
import dotenv from 'dotenv';
import { ObjectId } from 'mongodb';
import request from 'supertest';
import { createApp } from '../app.js';
import { assertTestDatabaseName, connectToDatabase, createMongoClient } from '../db.js';

dotenv.config({ quiet: true });

const MISSING_ID = 'ffffffffffffffffffffffff';

let client;
let db;
let app;

beforeAll(async () => {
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

const createTask = async (body = { title: 'Aprender Express' }) => {
  const response = await request(app).post('/tasks').send(body);
  expect(response.status).toBe(201);
  return response.body;
};

describe('guardrail de la base de tests', () => {
  test.each(['tasks_db', '', undefined])('rechaza el nombre %p', (dbName) => {
    expect(() => assertTestDatabaseName(dbName)).toThrow('_test');
  });
});

describe('CRUD de /tasks', () => {
  test('recorre el ciclo completo: crear, listar, obtener, actualizar y borrar', async () => {
    const created = await request(app).post('/tasks').send({ title: '  Aprender Express  ' });
    expect(created.status).toBe(201);
    expect(created.headers.location).toBe(`/tasks/${created.body._id}`);
    expect(created.body).toMatchObject({ title: 'Aprender Express', description: '', completed: false });
    expect(created.body.createdAt).toBe(created.body.updatedAt);

    const path = created.headers.location;
    const listed = await request(app).get('/tasks');
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual([created.body]);

    const found = await request(app).get(path);
    expect(found.status).toBe(200);
    expect(found.body).toEqual(created.body);

    await wait(5);
    const updated = await request(app).put(path).send({ completed: true });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ title: 'Aprender Express', completed: true });
    expect(updated.body.createdAt).toBe(created.body.createdAt);
    expect(Date.parse(updated.body.updatedAt)).toBeGreaterThan(Date.parse(created.body.updatedAt));

    const deleted = await request(app).delete(path);
    expect(deleted.status).toBe(200);
    expect(deleted.body).toEqual({ message: 'Tarea eliminada', id: created.body._id });
    expect((await request(app).get(path)).status).toBe(404);
  });

  test('guarda la tarea en MongoDB con tipos nativos', async () => {
    const { _id } = await createTask({ title: 'Persistir', description: 'En disco', completed: true });
    const stored = await db.collection('tasks').findOne({ _id: new ObjectId(_id) });
    expect(stored).toMatchObject({ title: 'Persistir', description: 'En disco', completed: true });
    expect(stored.createdAt).toBeInstanceOf(Date);
    expect(stored.updatedAt).toBeInstanceOf(Date);
  });

  test('devuelve una lista vacía si no hay tareas', async () => {
    const response = await request(app).get('/tasks');
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  test('lista primero las más recientes y filtra por completed', async () => {
    await createTask({ title: 'Pendiente' });
    await wait(5);
    await createTask({ title: 'Hecha', completed: true });
    const titles = async (path) => (await request(app).get(path)).body.map((task) => task.title);

    expect(await titles('/tasks')).toEqual(['Hecha', 'Pendiente']);
    expect(await titles('/tasks?completed=true')).toEqual(['Hecha']);
    expect(await titles('/tasks?completed=false')).toEqual(['Pendiente']);
  });

  test('ignora _id, createdAt y campos desconocidos al crear y al actualizar', async () => {
    const forged = { _id: MISSING_ID, createdAt: '2000-01-01T00:00:00.000Z', role: 'admin' };
    const created = await createTask({ title: 'Original', ...forged });
    expect(created._id).not.toBe(MISSING_ID);
    expect(created.createdAt).not.toBe(forged.createdAt);
    expect(created).not.toHaveProperty('role');

    const updated = await request(app).put(`/tasks/${created._id}`).send({ title: 'Nueva', ...forged });
    expect(updated.status).toBe(200);
    expect(updated.body).toEqual({ ...created, title: 'Nueva', updatedAt: updated.body.updatedAt });
  });
});

describe('errores 400', () => {
  const expectBadRequest = (response) => {
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: expect.any(String) });
  };

  test.each([
    ['sin title', {}],
    ['title vacío', { title: '   ' }],
    ['title numérico', { title: 123 }],
    ['description numérica', { title: 'Ok', description: 1 }],
    ['completed como texto', { title: 'Ok', completed: 'true' }],
    ['un array', [{ title: 'Ok' }]],
  ])('POST con %s', async (_case, body) => {
    expectBadRequest(await request(app).post('/tasks').send(body));
    expect(await db.collection('tasks').countDocuments()).toBe(0);
  });

  test.each([
    ['cuerpo vacío', {}],
    ['solo _id', { _id: MISSING_ID }],
    ['title vacío', { title: '' }],
    ['completed nulo', { completed: null }],
  ])('PUT con %s', async (_case, body) => {
    const { _id } = await createTask();
    expectBadRequest(await request(app).put(`/tasks/${_id}`).send(body));
  });

  test('JSON mal formado', async () => {
    const response = await request(app).post('/tasks').type('json').send('{"title": ');
    expectBadRequest(response);
    expect(response.body.error).toBe('El cuerpo no es un JSON válido');
  });

  test.each([
    ['corto', '123'],
    ['de 12 caracteres', 'abcdefghijkl'],
    ['de 24 caracteres no hexadecimales', 'z'.repeat(24)],
    ['mal codificado en la URL', '%zz'],
  ])('id %s en GET, PUT y DELETE', async (_case, id) => {
    expectBadRequest(await request(app).get(`/tasks/${id}`));
    expectBadRequest(await request(app).put(`/tasks/${id}`).send({ title: 'Ok' }));
    expectBadRequest(await request(app).delete(`/tasks/${id}`));
  });

  test.each(['si', '', 'true&completed=false'])('filtro completed=%s', async (value) => {
    expectBadRequest(await request(app).get(`/tasks?completed=${value}`));
  });
});

describe('errores 404', () => {
  test('id inexistente en GET, PUT y DELETE', async () => {
    const path = `/tasks/${MISSING_ID}`;
    for (const response of [
      await request(app).get(path),
      await request(app).put(path).send({ title: 'Ok' }),
      await request(app).delete(path),
    ]) {
      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: 'Tarea no encontrada' });
    }
  });

  test('ruta desconocida', async () => {
    const response = await request(app).get('/desconocida');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Ruta no encontrada: GET /desconocida' });
  });
});

describe('estado de MongoDB', () => {
  test('GET /health responde 200 si MongoDB contesta al ping', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  describe('con MongoDB caído', () => {
    // Fallo real, sin mocks: un cliente que apunta a un puerto donde no escucha nadie.
    let unreachableClient;
    let unavailableApp;

    beforeAll(() => {
      unreachableClient = createMongoClient('mongodb://127.0.0.1:1', { serverSelectionTimeoutMS: 200 });
      unavailableApp = createApp({ db: unreachableClient.db('tasks_test') });
    });

    afterAll(() => unreachableClient.close());

    test('GET /health responde 503', async () => {
      const response = await request(unavailableApp).get('/health');
      expect(response.status).toBe(503);
      expect(response.body).toEqual({ status: 'down', error: 'MongoDB no responde' });
    });

    test('GET /tasks responde 500 sin filtrar detalles internos', async () => {
      const logged = jest.spyOn(console, 'error').mockImplementation(() => {});
      const response = await request(unavailableApp).get('/tasks');
      expect(response.status).toBe(500);
      expect(response.body).toEqual({ error: 'Error interno del servidor' });
      expect(logged).toHaveBeenCalledTimes(1);
      logged.mockRestore();
    });

    test('connectToDatabase rechaza la conexión', async () => {
      await expect(connectToDatabase({ url: 'mongodb://127.0.0.1:1', dbName: 'tasks_test' })).rejects.toThrow();
    });
  });
});
