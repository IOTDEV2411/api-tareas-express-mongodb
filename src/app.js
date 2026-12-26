import { readFileSync } from 'node:fs';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import {
  ValidationError,
  parseObjectId,
  parseTaskCreate,
  parseTaskFilter,
  parseTaskUpdate,
} from './validation.js';

const openapiDocument = parse(readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'));

// Express 4 no captura promesas rechazadas: sin esto, un fallo de MongoDB dejaría la petición colgada.
const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

const sendTaskNotFound = (res) => res.status(404).json({ error: 'Tarea no encontrada' });

// Recibe la base ya conectada: así los tests usan la app en memoria, sin abrir un puerto.
export function createApp({ db }) {
  const tasks = db.collection('tasks');
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', async (req, res) => {
    try {
      await db.command({ ping: 1 });
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'down', error: 'MongoDB no responde' });
    }
  });

  app.get('/tasks', asyncHandler(async (req, res) => {
    const filter = parseTaskFilter(req.query);
    res.json(await tasks.find(filter).sort({ createdAt: -1, _id: -1 }).toArray());
  }));

  app.get('/tasks/:id', asyncHandler(async (req, res) => {
    const task = await tasks.findOne({ _id: parseObjectId(req.params.id) });
    if (!task) return sendTaskNotFound(res);
    res.json(task);
  }));

  app.post('/tasks', asyncHandler(async (req, res) => {
    const now = new Date();
    const task = { ...parseTaskCreate(req.body), createdAt: now, updatedAt: now };
    const { insertedId } = await tasks.insertOne(task);
    res.status(201).location(`/tasks/${insertedId}`).json({ _id: insertedId, ...task });
  }));

  app.put('/tasks/:id', asyncHandler(async (req, res) => {
    const _id = parseObjectId(req.params.id);
    const changes = parseTaskUpdate(req.body);
    const task = await tasks.findOneAndUpdate(
      { _id },
      { $set: { ...changes, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!task) return sendTaskNotFound(res);
    res.json(task);
  }));

  app.delete('/tasks/:id', asyncHandler(async (req, res) => {
    const task = await tasks.findOneAndDelete({ _id: parseObjectId(req.params.id) });
    if (!task) return sendTaskNotFound(res);
    res.json({ message: 'Tarea eliminada', id: task._id });
  }));

  app.get('/openapi.json', (req, res) => res.json(openapiDocument));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));

  app.use((req, res) => {
    res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.path}` });
  });

  // Express reconoce el error handler por sus cuatro parámetros.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ValidationError) {
      return res.status(400).json({ error: error.message });
    }
    if (error instanceof SyntaxError && error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'El cuerpo no es un JSON válido' });
    }
    // Otros errores del cliente que detecta Express: URL mal codificada, cuerpo demasiado grande…
    if (error.status >= 400 && error.status < 500) {
      return res.status(400).json({ error: 'Petición no válida' });
    }
    console.error(error);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}
