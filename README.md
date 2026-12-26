# 🔧 API de Tareas — Express + MongoDB

[![pipeline](https://gitlab.codecrypto.academy/simeonvega24/1.1.120-api-express-task/badges/main/pipeline.svg)](https://gitlab.codecrypto.academy/simeonvega24/1.1.120-api-express-task/-/pipelines)
[![coverage](https://gitlab.codecrypto.academy/simeonvega24/1.1.120-api-express-task/badges/main/coverage.svg)](https://gitlab.codecrypto.academy/simeonvega24/1.1.120-api-express-task/-/pipelines)

## 🎯 Objetivo del proyecto

Construir un **API REST puro** (sin frontend) con Express.js y MongoDB, y aprender a **testearlo** con Jest y Supertest. Es el contrapunto al proyecto de lista de tareas en Next.js: aquí se ve cómo funciona un backend Node.js clásico e independiente.

Con este proyecto el alumno aprende:

- Cómo estructurar una aplicación **Express** separando la app del servidor (patrón necesario para testear).
- Cómo implementar un **CRUD REST** con el driver nativo de MongoDB.
- Cómo escribir **tests de integración** con Jest + Supertest sin levantar el servidor real.
- El uso de módulos ES (`"type": "module"`) en Node.js.
- Cómo describir la API con **OpenAPI** y comprobar con tests que el código cumple ese contrato.

## 🚀 Instalación y ejecución

Requisitos: Node.js ≥ 20.19 y MongoDB en marcha en `127.0.0.1:27017`.

```bash
npm install
cp .env.example .env
npm start            # producción
npm run dev          # desarrollo con auto-reload (node --watch)
```

La API queda en <http://127.0.0.1:3001> y su documentación interactiva en <http://127.0.0.1:3001/docs/>.

| Variable | Valor por defecto | Uso |
|---|---|---|
| `PORT` | `3001` | Puerto de la API |
| `HOST` | `127.0.0.1` | Interfaz en la que escucha: por defecto, solo este equipo. `0.0.0.0` la abre a toda la red, sin autenticación |
| `MONGO_URL` | `mongodb://127.0.0.1:27017` | Conexión a MongoDB (`127.0.0.1`, no `localhost`: escucha solo en IPv4) |
| `MONGO_DB` | `tasks_db` | Base de la aplicación |
| `MONGO_DB_TEST` | `tasks_test` | Base de los tests, que **la vacían**; debe terminar en `_test` |

## ⚙️ Funcionalidades (endpoints)

| Método | Ruta | Acción | Respuestas |
|--------|------|--------|------------|
| GET | `/tasks` | Listar tareas, las más recientes primero; filtro opcional `?completed=true\|false` | 200, 400 |
| GET | `/tasks/:id` | Obtener una tarea por ID | 200, 400, 404 |
| POST | `/tasks` | Crear tarea `{ title, description?, completed? }` | 201 + `Location`, 400 |
| PUT | `/tasks/:id` | Actualizar uno o varios campos | 200, 400, 404 |
| DELETE | `/tasks/:id` | Eliminar una tarea | 200, 400, 404 |
| GET | `/health` | Health check con `ping` real a MongoDB | 200, 503 |
| GET | `/docs/` | Documentación interactiva (Swagger UI) | 200 |
| GET | `/openapi.json` | Especificación OpenAPI en JSON | 200 |

Un fallo inesperado responde 500 con un mensaje genérico; el detalle solo queda en el log del servidor.

### Esquema de la colección `tasks`

```javascript
{
  _id: ObjectId,
  title: String,        // obligatorio, sin espacios en los extremos
  description: String,  // por defecto ""
  completed: Boolean,   // por defecto false
  createdAt: Date,      // no se puede modificar
  updatedAt: Date       // cambia en cada PUT
}
```

### Ejemplo de uso

Con la API en marcha (Bash o PowerShell 7; en PowerShell, escribe `curl.exe`):

```bash
curl -i -X POST http://127.0.0.1:3001/tasks -H "Content-Type: application/json" -d '{"title": "Aprender Express"}'
```

```http
HTTP/1.1 201 Created
Location: /tasks/6b2f9464b047795d741c16c7
Content-Type: application/json; charset=utf-8

{"_id":"6b2f9464b047795d741c16c7","title":"Aprender Express","description":"","completed":false,"createdAt":"2026-12-26T10:18:12.771Z","updatedAt":"2026-12-26T10:18:12.771Z"}
```

Una entrada no válida recibe un 400 con el motivo:

```bash
curl -i -X POST http://127.0.0.1:3001/tasks -H "Content-Type: application/json" -d '{"title": ""}'
```

```http
HTTP/1.1 400 Bad Request

{"error":"El campo \"title\" es obligatorio y debe ser un texto no vacío"}
```

## 🏗️ Arquitectura

```mermaid
flowchart LR
  cliente["Cliente<br/>curl, tests, navegador"]
  subgraph api["API Express (src/app.js)"]
    rutas["Rutas /tasks y /health"]
    validacion["Validación<br/>src/validation.js"]
    docs["/docs y /openapi.json"]
    errores["404 y error handler central"]
  end
  contrato["openapi.yaml"]
  mongo[("MongoDB<br/>127.0.0.1:27017")]

  cliente -->|HTTP| rutas
  cliente -->|HTTP| docs
  contrato -->|se carga al arrancar| docs
  rutas --> validacion
  validacion -->|entrada válida| mongo
  mongo -->|200 / 201| cliente
  validacion -->|entrada no válida| errores
  rutas -->|fallo inesperado| errores
  rutas -->|ping fallido: 503| cliente
  errores -->|400 / 404 / 500 en JSON| cliente
```

`src/index.js` queda fuera del flujo de peticiones: lee `.env`, conecta a MongoDB, crea la app con `createApp({ db })`, escucha en el puerto y cierra todo con `SIGINT`/`SIGTERM`.

| Capa | Tecnología |
|------|------------|
| Servidor | Express 4 |
| Base de datos | MongoDB (driver nativo 6.x) |
| Contrato y documentación | OpenAPI 3.0.3 + Swagger UI |
| Tests | Jest 30 + Supertest |
| Calidad | ESLint (JS y YAML), cobertura y GitLab CI |

### Estructura de carpetas

```
openapi.yaml              # Contrato HTTP: fuente única de verdad
src/
  app.js                  # createApp({ db }): rutas y errores, sin abrir puerto ni conectar
  index.js                # Punto de entrada: conecta a Mongo y arranca el servidor
  db.js                   # Conexión a MongoDB y protección de la base de tests
  validation.js           # Validación de la entrada, sin depender de Express
  __tests__/
    tasks.test.js         # Tests de integración del CRUD y los errores
    openapi.test.js       # Tests de contrato
scripts/
  benchmark.mjs           # Latencias p50/p95
  ci-mongo.mjs            # MongoDB temporal para la CI
  validate-openapi.mjs    # Validación de openapi.yaml
docs/                     # ADRs, benchmark y uso de IA
```

## 📘 OpenAPI

[`openapi.yaml`](openapi.yaml) describe rutas, esquemas, ejemplos y errores. Los tests comprueban que coincide con la API: mismas rutas, mismos códigos y misma forma de respuesta.

Abre Swagger UI en `127.0.0.1`, no en `localhost`: para el navegador sería otro origen y «Try it out» fallaría.

## ✅ Verificación

```bash
npm run lint               # ESLint en JS y YAML
npm run openapi:validate   # openapi.yaml es OpenAPI 3.0.3 válido
npm test                   # tests y cobertura, contra MongoDB local (tasks_test)
npm run bench              # benchmark, unos 50 s
```

**Cobertura:** 80,32 % de líneas en total; 100 % en `app.js`, `db.js` y `validation.js`. `index.js` cuenta como 0 %: los tests no arrancan el proceso.

**Persistencia:** crea una tarea, detén la API con Ctrl+C, arráncala y repite `curl http://127.0.0.1:3001/tasks`. Para verla directamente en MongoDB:

```bash
node --input-type=module -e "import { MongoClient } from 'mongodb'; const c = new MongoClient('mongodb://127.0.0.1:27017'); console.log(await c.db('tasks_db').collection('tasks').find().toArray()); await c.close()"
```

**CI:** en cada push, [`.gitlab-ci.yml`](.gitlab-ci.yml) ejecuta lint, validación de OpenAPI y tests con cobertura. El runner no tiene Docker, así que `npm run test:ci` arranca su propio MongoDB temporal.

## 🚢 Despliegue

En cualquier servidor con Node.js ≥ 20.19 y acceso a MongoDB, con las variables de entorno definidas:

```bash
npm ci --omit=dev
npm start
curl http://127.0.0.1:3001/health   # {"status":"ok"}
```

No hay despliegue público. La API no tiene autenticación, así que por defecto solo escucha en `127.0.0.1`. Antes de publicarla harían falta autenticación (por ejemplo, una API key para escribir), HTTPS mediante un proxy inverso, límite de peticiones y paginación en `GET /tasks`. Antes de usar una URL `mongodb+srv://` (Atlas), lee el aviso de seguridad del [ADR 0001](docs/adr/0001-arquitectura-express-mongodb.md).

## 💡 Solución y decisiones

1. **Separar `app.js` de `index.js`** es la decisión clave: `app.js` exporta una fábrica que recibe la base de datos, de modo que Supertest puede hacer peticiones en memoria; `index.js` es el único que llama a `listen()`. A cambio, `index.js` no lo cubren los tests. → [ADR 0001](docs/adr/0001-arquitectura-express-mongodb.md)
2. **Una sola conexión a MongoDB** para todo el proceso: 0,79 ms por consulta (p50) frente a 16,69 ms abriendo una por petición. → [Benchmarks](docs/benchmarks.md)
3. **OpenAPI escrito a mano, con tests de contrato**, en lugar de generarlo o validar con un middleware. A cambio, las reglas de entrada están en dos sitios. → [ADR 0002](docs/adr/0002-contrato-openapi.md)
4. **`PUT` acepta cambios parciales** y omite `_id` y `createdAt`. Es menos estricto que un reemplazo completo, pero permite marcar una tarea con `{"completed": true}` y evita necesitar `PATCH`.
5. **Tests contra MongoDB real**, sin mocks: más fieles, pero necesitan una base en marcha.

El uso de IA (prompts, cambios sobre el borrador, errores detectados y verificación) está en [docs/uso-de-ia.md](docs/uso-de-ia.md).

<!-- BEGIN cc:que-se-valora -->
¡Hola! Soy tu tutor y estoy aquí para ayudarte a entender qué es lo que buscamos cuando corregimos tu proyecto "Api Express Task". Es importante que sepas en qué nos fijamos para que puedas enfocar tus esfuerzos.

## 📋 Qué se valora

Cuando revisamos tu proyecto, **lo que más pesa** es que tu API funcione tal y como se pide en el enunciado, es decir, que cumpla con todas las funcionalidades requeridas.

También le damos un **peso importante** a la calidad de tu código y a cómo has estructurado tu proyecto, buscando que sea limpio, legible y bien organizado.

El vídeo demo tiene un **peso importante** porque nos permite ver tu API en acción y cómo interactúas con ella, demostrando que realmente funciona.

Finalmente, aunque con un **peso menor**, valoramos la documentación que incluyas y las decisiones que hayas tomado, explicando por qué hiciste las cosas de cierta manera.

Recuerda que el detalle del enunciado es lo que manda para saber qué tienes que hacer, y la evaluación no penaliza por cosas que el enunciado no te haya pedido.
<!-- END cc:que-se-valora -->
