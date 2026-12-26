import { MongoClient } from 'mongodb';

export const DEFAULT_MONGO_URL = 'mongodb://127.0.0.1:27017';

// El driver espera 30 s por defecto; con 2 s, /health puede responder 503 a tiempo.
const SERVER_SELECTION_TIMEOUT_MS = 2000;

export function createMongoClient(url = DEFAULT_MONGO_URL, options = {}) {
  return new MongoClient(url, {
    serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
    ...options,
  });
}

export async function connectToDatabase({ url, dbName }) {
  const client = createMongoClient(url);
  try {
    await client.connect();
    const db = client.db(dbName);
    await db.command({ ping: 1 });
    return { client, db };
  } catch (error) {
    await client.close();
    throw error;
  }
}

// Guardrail: se llama antes de cualquier borrado masivo (tests y benchmark).
export function assertTestDatabaseName(dbName) {
  if (typeof dbName !== 'string' || !dbName.endsWith('_test')) {
    throw new Error(`La base "${dbName}" no termina en "_test": se aborta para no borrar datos reales`);
  }
  return dbName;
}
