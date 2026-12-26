import { ObjectId } from 'mongodb';

const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function parseObjectId(id) {
  // ObjectId.isValid() también acepta cualquier string de 12 caracteres: hace falta la expresión regular.
  if (!OBJECT_ID_PATTERN.test(id) || !ObjectId.isValid(id)) {
    throw new ValidationError('El id debe tener 24 caracteres hexadecimales');
  }
  return new ObjectId(id);
}

const fieldParsers = {
  title(value) {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new ValidationError('El campo "title" es obligatorio y debe ser un texto no vacío');
    }
    return value.trim();
  },
  description(value) {
    if (typeof value !== 'string') {
      throw new ValidationError('El campo "description" debe ser un texto');
    }
    return value;
  },
  completed(value) {
    if (typeof value !== 'boolean') {
      throw new ValidationError('El campo "completed" debe ser true o false');
    }
    return value;
  },
};

// Allowlist: solo se copian los campos conocidos; _id, createdAt y cualquier otro se ignoran.
function pickAllowedFields(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('El cuerpo debe ser un objeto JSON');
  }
  const fields = {};
  for (const [name, parse] of Object.entries(fieldParsers)) {
    if (Object.hasOwn(body, name)) {
      fields[name] = parse(body[name]);
    }
  }
  return fields;
}

export function parseTaskCreate(body) {
  const fields = pickAllowedFields(body);
  return {
    title: fieldParsers.title(fields.title),
    description: fields.description ?? '',
    completed: fields.completed ?? false,
  };
}

export function parseTaskUpdate(body) {
  const fields = pickAllowedFields(body);
  if (Object.keys(fields).length === 0) {
    throw new ValidationError('Indica al menos un campo: "title", "description" o "completed"');
  }
  return fields;
}

export function parseTaskFilter(query) {
  if (query.completed === undefined) {
    return {};
  }
  if (query.completed !== 'true' && query.completed !== 'false') {
    throw new ValidationError('El filtro "completed" debe ser true o false');
  }
  return { completed: query.completed === 'true' };
}
