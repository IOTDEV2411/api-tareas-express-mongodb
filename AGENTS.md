# AGENTS.md — API de Tareas (Express 4 + MongoDB 6.x + OpenAPI 3.0.3)

Guía de trabajo para agentes de IA en este repositorio. Complementa `README.md` (enunciado), `PROMPT.md`
(requisitos) y `..\..\CLAUDE.md` (rúbrica, CI y lecciones). Si algo se contradice, se pregunta al alumno.

**Reglas permanentes:** decidir antes de implementar; aprobar una fase no autoriza la siguiente; ningún
`git commit` ni `git push` sin autorización explícita; no usar skills de terceros (`api-design-principles`, `skills.sh`).

## 1. Contexto y trazabilidad con la rúbrica

### Entorno

- Windows, Node v24.18.0, npm 11.16.0, proyecto en `D:\` (NTFS compartido).
- MongoDB 8.2 nativo, como servicio de Windows, en `127.0.0.1:27017` (`bindIp` solo IPv4).
- Docker Desktop no está activo y no se necesita. `mongosh` y `ffprobe` no están en el PATH.
- Ficheros en UTF-8 sin BOM, con saltos LF.

### Mapeo de `microproyecto-software-v1` (v1.1)

Los ítems describen el objetivo; ninguno se da por cumplido sin evidencia (fichero, comando o URL).

| Ítem | Cómo se cubre aquí |
|---|---|
| `fn_se_instala` | `npm install` |
| `fn_arranca_local` | `npm start` en `http://127.0.0.1:3001` |
| `fn_flujo_principal_funciona` | CRUD completo de `/tasks` |
| `fn_persistencia_efectiva` | Reinicio de la API y consulta en `tasks_db` (sección 7) |
| `fn_validaciones_de_entrada` | `src/validation.js`, con respuestas 400 |
| `fn_manejo_errores_consistente` | Error handler central y JSON `{ "error": "..." }` |
| `fn_funciones_completas_del_enunciado` | Los 6 endpoints del README |
| `fn_features_extra_pertinentes` | Filtro `?completed=true\|false` en `GET /tasks`, aprobado el 2026-12-26. OpenAPI es requisito del proyecto (`PROMPT.md`), no se cuenta como extra |
| `fn_estados_intermedios_ui` | **N/A:** API sin frontend; Swagger UI es documentación |
| `fn_deploy_publico_accesible` | **Pendiente de decisión del alumno** |
| `cq_estructura_carpetas_clara` | Estructura de la sección 2 |
| `cq_nombres_descriptivos` | Nombres del dominio; nada de `tmp`, `data2` o `aux` |
| `cq_separacion_responsabilidades` | `db`, `validation`, `app` e `index` separados |
| `cq_dependencias_lockeadas` | `package-lock.json` versionado |
| `cq_tests_minimos` | Jest + Supertest, `npm test` |
| `cq_linter_configurado` | `eslint.config.js` (JS y YAML) |
| `cq_sin_secretos_en_repo` | `.env` ignorado, `.env.example` versionado |
| `cq_arquitectura_razonada` | `createApp({ db })` con dependencias inyectadas |
| `cq_cobertura_alta` | Cobertura de Jest, en el README y en GitLab |
| `cq_ci_funcional` | `.gitlab-ci.yml` con el último pipeline en verde |
| `dc_readme_presente`, `dc_seccion_uso`, `dc_comandos_verificacion` | `README.md` ampliado, con comandos ejecutados literalmente |
| `dc_env_example` | `.env.example` con todas las variables |
| `dc_diagrama_arquitectura` | Diagrama Mermaid en el README |
| `dc_decisiones_documentadas`, `dc_adrs_o_decision_log` | Sección «Decisiones» y `docs/adr/` |
| `dc_cambios_ia_documentados` | `docs/uso-de-ia.md` |
| `dc_justificacion_cuantitativa` | `docs/benchmarks.md` |
| `dc_instrucciones_deploy` | Pasos verificables: `npm ci`, `npm start` y comprobación con `curl.exe` |
| Ítems `vd_*` (10) | Checklist de vídeo de la sección 8 |

## 2. Stack fijado y estructura

- **Módulos ES:** `"type": "module"`.
- **`dependencies`:** `express@4`, `mongodb@6` (driver nativo), `dotenv`, `swagger-ui-express`, `yaml`.
- **`devDependencies`:** `jest@30`, `supertest`, `cross-env`, `eslint`, `@eslint/js`, `globals`, `eslint-plugin-yml`,
  `@apidevtools/swagger-parser`, `mongodb-memory-server-core`.
- `mongodb-memory-server-core` es **exclusivo de `scripts/ci-mongo.mjs`**: prohibido en `src/` y `src/__tests__/`.
- Ramas de las herramientas: `eslint@9`, `eslint-plugin-yml@1`, `globals@16`, `@apidevtools/swagger-parser@12` y
  `mongodb-memory-server-core@11`, por el Node del runner (sección 6).
- Cualquier otra dependencia requiere autorización.

```text
.
├── .env                      # local, no versionado
├── .env.example
├── .gitattributes            # fuerza saltos LF
├── .gitignore
├── .gitlab-ci.yml
├── AGENTS.md
├── PROMPT.md
├── README.md
├── eslint.config.js
├── jest.config.js
├── openapi.yaml              # fuente única de verdad del contrato HTTP
├── package.json
├── package-lock.json
├── docs/
│   ├── adr/                  # un fichero por decisión: NNNN-titulo.md
│   ├── benchmarks.md
│   └── uso-de-ia.md
├── scripts/
│   ├── benchmark.mjs         # npm run bench, sobre tasks_test
│   ├── ci-mongo.mjs          # solo CI
│   └── validate-openapi.mjs  # npm run openapi:validate
└── src/
    ├── app.js                # createApp({ db }): rutas y errores
    ├── db.js                 # conexión y cierre de MongoDB
    ├── index.js              # arranque y cierre del proceso
    ├── validation.js         # validación pura, sin Express
    └── __tests__/
        ├── openapi.test.js
        └── tasks.test.js
```

## 3. Principios REST y exclusiones

- Recursos en plural y semántica HTTP correcta.
- `POST` responde 201 con la cabecera `Location: /tasks/<id>`.
- Errores siempre en JSON, `{ "error": "mensaje claro" }`, sin stack traces ni detalles internos.
- Allowlist explícita de entrada: `title`, `description` y `completed`. El resto de campos se ignora.
- `openapi.yaml` es un contrato vivo: cambia en la misma tarea que el código y los tests.

**Exclusiones:** GraphQL, PATCH, versionado (`/api/v1/`), CORS/Helmet, rate limiting, autenticación, borrado
lógico, Mongoose y `express-openapi-validator` (`src/validation.js` se mantiene explícito para mayor claridad).

**Filtro aprobado:** `?completed=true|false` en `GET /tasks`; cualquier otro valor responde 400.

## 4. Contrato HTTP

### Esquema `tasks`

| Campo | Tipo | Reglas |
|---|---|---|
| `_id` | `ObjectId` en BD, string de 24 hex en JSON | Generado, inmutable |
| `title` | string | Obligatorio al crear, con `trim`, no vacío |
| `description` | string | Por defecto `""` |
| `completed` | boolean | Por defecto `false`; no se convierten strings |
| `createdAt` | `Date` en BD, `date-time` ISO 8601 en JSON | Generado, inmutable |
| `updatedAt` | `Date` en BD, `date-time` ISO 8601 en JSON | Se renueva en cada `PUT` |

### Endpoints

| Método y ruta | Éxito | Errores |
|---|---|---|
| `GET /health` | 200 `HealthOk` | 503 `HealthError` si falla el `ping` |
| `GET /tasks` | 200, array de `Task`, primero las más recientes | 400, 500 |
| `GET /tasks/:id` | 200 `Task` | 400, 404, 500 |
| `POST /tasks` | 201 `Task` + `Location` | 400, 500 |
| `PUT /tasks/:id` | 200 `Task` | 400, 404, 500 |
| `DELETE /tasks/:id` | 200 `DeleteResponse` | 400, 404, 500 |
| `GET /openapi.json` | 200, especificación en JSON | — |
| `GET /docs/` | 200, Swagger UI | `GET /docs` redirige con 301 a `/docs/` |

- `PUT` acepta uno o varios campos de la allowlist. Sin ninguno válido (cuerpo vacío o solo `_id`), responde 400.
- Una ruta desconocida responde 404 en JSON.
- `DeleteResponse`: `{ "message": "Tarea eliminada", "id": "..." }`. `HealthOk`: `{ "status": "ok" }`.
  `HealthError`: `{ "status": "down", "error": "MongoDB no responde" }`.

### `openapi.yaml` (3.0.3)

- Obligatorio: `info`, `servers` (`http://127.0.0.1:3001`), `tags` (`Health`, `Tasks`), `paths` completos, respuestas
  reutilizables y ejemplos.
- Esquemas: `Task`, `TaskCreate`, `TaskUpdate`, `DeleteResponse`, `HealthOk`, `HealthError` y `ErrorResponse`.
- `TaskUpdate` lleva `minProperties: 1` y una nota: los campos fuera de la allowlist, como `_id` y `createdAt`, se
  ignoran. `minProperties` no rechaza `{ "_id": "..." }`; ese caso lo rechaza `src/validation.js`.
- Carga en `src/app.js`: `yaml.parse(readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8'))`.
- `/openapi.json` y `/docs` se montan antes del 404.
- Abrir Swagger UI en `http://127.0.0.1:3001/docs/`, no en `localhost`: sería otro origen respecto a `servers` y, sin
  CORS, «Try it out» fallaría.

## 5. Persistencia y guardrails técnicos

### Variables de entorno

```env
PORT=3001
HOST=127.0.0.1
MONGO_URL=mongodb://127.0.0.1:27017
MONGO_DB=tasks_db
MONGO_DB_TEST=tasks_test
```

Nunca `localhost` en `.env`, `.env.example` ni en valores por defecto del código.

### MongoDB

- Siempre MongoDB real, sin arrays ni mocks: en local, el servicio de Windows; en CI, el `mongod` de `scripts/ci-mongo.mjs`.
- **Guardrail obligatorio:** los tests abortan antes de `deleteMany({})` si `MONGO_DB_TEST` no termina en `_test`.
- En `mongodb@6`, `findOneAndUpdate` y `findOneAndDelete` devuelven el documento o `null`. `PUT` usa
  `returnDocument: 'after'` y nunca incluye `_id` ni `createdAt` en `$set`.
- ID válido: `/^[0-9a-fA-F]{24}$/` **y** `ObjectId.isValid(id)`. `isValid` por sí solo acepta strings de 12 caracteres.

### Aplicación

- `src/app.js` exporta `createApp({ db })`: ni conecta a MongoDB ni llama a `listen()`.
- `src/index.js` lee `.env`, conecta, verifica con `ping`, escucha en `HOST`:`PORT` y cierra servidor y cliente en
  `SIGINT`/`SIGTERM`. En Windows el cierre se prueba con Ctrl+C: `SIGTERM` no se entrega como en Linux.
- Express 4 no captura promesas rechazadas: cada handler asíncrono usa `asyncHandler`.
- Error handler central: `SyntaxError` de JSON → 400; error inesperado → log en servidor y 500 genérico.
- `serverSelectionTimeoutMS` corto, para que `/health` responda 503 sin esperar los 30 s por defecto.
- Script de tests portable: `cross-env NODE_OPTIONS=--experimental-vm-modules jest --runInBand`.

## 6. CI en GitLab (`gitlab.codecrypto.academy`)

- Job con `tags: [cloudrun]` y ejecutor shell: sin `image:` ni `services:`.
- Caché de npm y de `MONGOMS_DOWNLOAD_DIR`, ambas dentro de `$CI_PROJECT_DIR`.
- Pasos: `npm ci` → ESLint (JS, `openapi.yaml` y `.gitlab-ci.yml`) → validación OpenAPI y tests con cobertura, bajo
  `scripts/ci-mongo.mjs`.
- `SwaggerParser.validate()` se ejecuta en `npm run openapi:validate` y dentro de `openapi.test.js`.
- Cobertura de Jest con reporters `text`, `text-summary` y `cobertura`; `coverage: '/Lines\s*:\s*(\d+(?:\.\d+)?)%/'` y
  `artifacts: reports: coverage_report` con `coverage/cobertura-coverage.xml`.

### Diferencias con las referencias reales

| Aspecto | TAREA_01 | TAREA_04 | Este proyecto |
|---|---|---|---|
| Tests | Vitest | `node:test` | Jest 30 con ESM |
| Cobertura | `@vitest/coverage-v8` | `c8`, con umbral del 60 % | La integrada en Jest |
| Regex | Fila `All files` | Línea `Lines` | Línea `Lines` |
| MongoDB en CI | `ci-mongo.mjs`, exporta `MONGODB_URI` | No usa | `ci-mongo.mjs`, exporta `MONGO_URL` y `MONGO_DB_TEST=tasks_test` |
| ESLint | 9, `eslint-config-next`, sin YAML | 9, `@eslint/js` + `eslint-plugin-yml` 1 | JS + YAML, a partir de TAREA_04 |
| Config de ESLint | `eslint.config.mjs` | `eslint.config.mjs` | `eslint.config.js` |
| Caché | `.npm/` y binario de `mongod` 8.2.6 | `.npm/` | Como TAREA_01 |
| Pasos | lint, tests, build | lint, cobertura | lint, tests con cobertura; sin build |

**Versión de Node del runner: sin confirmar;** el primer paso del job la muestra. Por eso se evitan `eslint` 10 (≥ 20.19) y
`@apidevtools/swagger-parser` 13.1 (≥ 22.19). `mongodb-memory-server-core` 11, la rama de TAREA_01, ya exige ≥ 20.19.

## 7. Pruebas, persistencia y benchmark

### `src/__tests__/tasks.test.js`

- `GET /health`: 200 con MongoDB disponible; 503 con un cliente real apuntando a un puerto cerrado, sin mocks.
- CRUD completo: `Location` en `POST`, `createdAt` inmutable y `updatedAt` posterior tras `PUT`.
- 400: `title` vacío, tipos erróneos, JSON roto, ID corto, ID de 12 caracteres, `PUT` vacío o solo con `_id`.
- 404: ID inexistente en `GET`/`PUT`/`DELETE` y ruta desconocida.
- Cierre del cliente en `afterAll()`.

### `src/__tests__/openapi.test.js`

- `SwaggerParser.validate()` sobre `openapi.yaml`.
- `GET /openapi.json`: 200, coherente con `paths` y `schemas`.
- `GET /docs/`: 200 en HTML; `GET /docs`: 301 a `/docs/`.
- Las 6 operaciones declaradas existen en la app, con los mismos códigos y forma de payload.

### Persistencia en `tasks_db`

1. `POST /tasks` → 201 + `Location`; anotar el ID.
2. Detener la API y volver a arrancarla.
3. `GET /tasks` → la tarea sigue ahí.
4. Consultar `tasks_db.tasks` con Node y el driver `mongodb` (no hay `mongosh` en el PATH).
5. Borrar **solo** la tarea de prueba, por su ID.

### `docs/benchmarks.md`

Método, tabla con latencias p50/p95 medidas contra MongoDB 8.2 local, conclusión y límites. Solo números medidos,
nunca estimados.

## 8. Documentación, entregables y vídeo

### Documentación

- `docs/adr/`: contexto / decisión / consecuencias. Como mínimo, un ADR de arquitectura Express + MongoDB y otro de
  OpenAPI 3.0.3.
- `docs/uso-de-ia.md`: qué se pidió, tabla borrador → cambio → motivo, errores detectados y verificación. Incluye el
  descarte de `api-design-principles`, el ajuste local/CI y la incorporación posterior de OpenAPI. Se escribe a medida
  que se trabaja.
- `docs/benchmarks.md`: según la sección 7.
- `README.md`: enlaces al trío anterior, Mermaid con flujos de error y rutas `/docs` y `/openapi.json`, badges y comandos
  verificados. El bloque `cc:que-se-valora` queda intacto. Solo se modifica en la fase que lo autorice.

### Checklist de vídeo (6:30–7:15, nunca más de 7:30)

- [ ] Problema y objetivo; intro breve (≈30 s).
- [ ] Diagrama de arquitectura (≈30 s).
- [ ] CRUD principal y Swagger UI en vivo en `/docs/`.
- [ ] Error 4xx explícito y visible con `curl.exe`.
- [ ] Persistencia real tras reiniciar la API.
- [ ] Tests, cobertura y pipeline en verde.
- [ ] Código `.js` y `openapi.yaml` a pantalla completa, señalando líneas y explicando el porqué (≈60 s).
- [ ] Cierre al final (≈40 s), con las cuatro frases literales: «qué logré», «qué aprendí», «qué mejoraría» y
      «próximos pasos».
- [ ] Audio claro, y pistas y duración validadas con `ffprobe` (hay que instalarlo o indicar su ruta).
