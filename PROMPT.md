# PROMPT — API de Tareas (Express 4 + MongoDB 6.x + OpenAPI)

Construye una API REST pura (sin frontend) para gestionar tareas usando Express 4,
el driver nativo de MongoDB 6.x, especificación OpenAPI 3.0.3, módulos ES
(`"type": "module"`), Jest 30 y Supertest, cumpliendo íntegramente `README.md`, la
especificación OpenAPI del proyecto y la rúbrica `microproyecto-software-v1` (v1.1)
definida en `..\..\CLAUDE.md`.

## Requisitos de ingeniería
- Separar `src/app.js` (fábrica `createApp({ db })`, sin abrir puerto ni conectar) de
  `src/index.js` (bootstrap, lectura de `.env`, `listen` y cierre limpio en `SIGINT`/`SIGTERM`).
- Persistir realmente en MongoDB local (`mongodb://127.0.0.1:27017`, no `localhost`):
  `tasks_db` para ejecución local/demo y `tasks_test` para tests de integración.
- Implementar los 6 endpoints de la API (`GET /health`, `GET /tasks`, `GET /tasks/:id`,
  `POST /tasks`, `PUT /tasks/:id`, `DELETE /tasks/:id`) con validación de entrada y
  respuestas JSON consistentes (`200`, `201` + `Location`, `400`, `404`, `500` sin stack
  trace, `503` en `/health` si falla el `ping`).
- Mantener `openapi.yaml` (OpenAPI 3.0.3) en la raíz como fuente única de verdad del
  contrato HTTP (esquemas, ejemplos, cabeceras, errores y `servers` apuntando a
  `http://127.0.0.1:3001`), expuesto en `GET /openapi.json` y servido como documentación
  interactiva con Swagger UI en `GET /docs`.
- Validar `openapi.yaml` automáticamente (ESLint con `eslint-plugin-yml` para sintaxis y
  claves duplicadas, y `@apidevtools/swagger-parser` + checks de contrato en Jest).
- Mantener ESLint versionado, cobertura reportada (`text`, `text-summary`, `cobertura`)
  y `.gitlab-ci.yml` funcional para el runner `tags: [cloudrun]` (shell sin Docker)
  adaptando el patrón `mongodb-memory-server-core` + `scripts/ci-mongo.mjs` de `TAREA_01`.
- Documentar en el repo: `AGENTS.md`, `docs/adr/`, `docs/uso-de-ia.md`, `docs/benchmarks.md`
  y `README.md` (con diagrama Mermaid incluyendo flujos de error y rutas OpenAPI, badges,
  pasos de verificación reales y conservando el bloque `cc:que-se-valora`).

## Restricciones
- No usar skills de terceros (`api-design-principles` / `skills.sh`).
- No usar Mongoose, Express 5, GraphQL ni mocks en memoria en `src/` ni en los tests locales.
- No añadir autenticación, rate limiting ni versionado `/api/v1/` salvo indicación expresa.
- No ejecutar `git commit` ni `git push` sin autorización explícita.