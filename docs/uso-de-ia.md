# Uso de IA en el proyecto

- **Herramienta:** Claude Code (modelo Claude Opus 5.6).
- **Reparto:** la IA escribió el código, los tests y la documentación. El alumno redactó los prompts, fijó stack y alcance,
  y aprobó cada fase antes de ejecutarla.

## 1. Del prompt original al mejorado

**Prompt original** (extracto):

```text
Lee README.md y verifica las reglas heredadas de ..\..\CLAUDE.md.
Antes de crear archivos o instalar paquetes, preséntame un plan breve [...]
- Stack fijado por el enunciado: Express 4 (express@4), driver nativo MongoDB 6.x (mongodb@6), dotenv,
  Jest 30 (jest@30), Supertest, cross-env y "type": "module".
  No uses Mongoose, Express 5 ni dependencias extra no solicitadas.
- NO modifiques README.md ni ..\..\CLAUDE.md.
```

**Prompt mejorado:** [`PROMPT.md`](../PROMPT.md), ejecutado en dos fases: primero el diseño ([`AGENTS.md`](../AGENTS.md)) y
después la implementación.

| Aspecto | Original | Mejorado |
|---|---|---|
| Contrato HTTP | Solo en el README | `openapi.yaml` como fuente única de verdad, con Swagger UI |
| Linter y CI | Imposibles: «sin dependencias extra» | ESLint, cobertura y `.gitlab-ci.yml` |
| Documentación | README intocable | ADRs, benchmark, uso de IA y README ampliado |
| Exclusiones | Mongoose y Express 5 | También autenticación, rate limiting, versionado y GraphQL |

## 2. Borrador → cambio → motivo

| Borrador | Cambio | Motivo |
|---|---|---|
| Usar la skill `api-design-principles` (skills.sh) | Descartada; principios REST propios en `AGENTS.md` | Decisión del alumno: sin skills de terceros |
| API sin especificación | OpenAPI 3.0.3 y tests de contrato | Incorporada por el alumno en `PROMPT.md` |
| MongoDB de CI igual que en TAREA_01 | `ci-mongo.mjs` exporta `MONGO_URL` y `MONGO_DB_TEST`, no `MONGODB_URI` | Usar las variables de este proyecto |
| `mongodb-memory-server-core` para los tests | Solo en CI; en local, el MongoDB instalado | Probar contra la base real del entorno |
| Últimas versiones de las herramientas | ESLint 9, `swagger-parser` 12 y `mongodb-memory-server-core` 11 | No se conoce la versión de Node del runner; `swagger-parser` 13.1 exige ≥ 22.19 |
| Sin filtros en `GET /tasks` | `?completed=true\|false` | Propuesto por la IA y aprobado por el alumno |
| `localhost` en la URL de MongoDB | `127.0.0.1` | MongoDB escucha solo en IPv4 |

## 3. Errores detectados

- **Benchmark engañoso:** la primera versión medía con `fetch` y daba 15 ms en todos los endpoints. Se detectó porque no
  cuadraba con la consulta directa (0,79 ms). Detalle en [benchmarks](benchmarks.md#un-error-de-medición-corregido).
- **`minProperties: 1` no basta:** `{ "_id": "..." }` cumple el esquema `TaskUpdate`, pero no cambia nada. Lo rechaza
  `src/validation.js` y hay un test para ello.
- **`ObjectId.isValid()` acepta strings de 12 caracteres:** se añadió la expresión regular de 24 hexadecimales, con test.
- **`npm audit` marca `mongodb@6` como crítica:** se analizó en lugar de ejecutar `npm audit fix --force`, que habría
  instalado la versión 8 e incumplido el enunciado. Análisis en el [ADR 0001](adr/0001-arquitectura-express-mongodb.md).
- **La API escuchaba en toda la red:** el código de la IA llamaba a `listen(port)` sin host, y el log decía `127.0.0.1`
  aunque `netstat` mostraba `0.0.0.0:3001`. Se detectó al revisar qué haría falta para un despliegue público. Ahora
  `HOST` vale `127.0.0.1` por defecto.

## 4. Cómo se verificó

- `npm run lint`, `npm run openapi:validate` y `npm test`: 38 tests contra MongoDB real, 80,32 % de líneas.
- `npm run test:ci` en local, con el `mongod` temporal que usará el pipeline.
- Persistencia: crear una tarea, detener la API, arrancarla, leerla por HTTP y directamente en `tasks_db`, y borrarla.
- Arranque con el puerto ocupado y con MongoDB inaccesible: mensaje claro y código de salida 1.
- Cierre limpio: el alumno pulsó Ctrl+C en una terminal real; la API cerró el servidor y la conexión a MongoDB, y la tarea
  seguía ahí tras reiniciar.
