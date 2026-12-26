# ADR 0001: Express 4 con `createApp({ db })` y el driver nativo de MongoDB

- **Estado:** aceptada
- **Fecha:** 2026-12-26

## Contexto

El enunciado pide una API REST con Express 4 y el driver nativo de MongoDB 6.x, y tests de integración con Supertest sin
levantar el servidor real. Había que decidir quién abre la conexión, cuántas se abren y cómo recibe la app la base.

## Decisión

- `src/app.js` exporta `createApp({ db })`: recibe la base ya conectada y no abre puertos ni conexiones.
- `src/index.js` es el único que lee `.env`, conecta, escucha y cierra. Usa **un solo `MongoClient`** durante toda la vida
  del proceso; el driver gestiona su pool.
- `src/validation.js` contiene reglas puras, sin Express, y `src/db.js` todo lo relativo a la conexión.
- Se usa el driver nativo, sin Mongoose: el esquema tiene tres campos editables y la validación cabe en un fichero.
- Los tests usan MongoDB real, sin mocks. El fallo de la base se provoca con un cliente que apunta a un puerto cerrado.

La conexión única se justifica con números: la misma consulta tarda 0,79 ms (p50) con el cliente compartido y 16,69 ms
abriendo uno por petición, unas 21 veces más ([benchmarks](../benchmarks.md)).

## Consecuencias

- Los tests inyectan `tasks_test` sin tocar `tasks_db` ni ocupar el puerto 3001.
- Los tests necesitan un MongoDB en marcha: en local, el instalado; en CI, el que arranca `scripts/ci-mongo.mjs`.
- `src/index.js` queda fuera de los tests automáticos. Se comprueba arrancando la API de verdad.
- Express 4 no captura promesas rechazadas, así que cada handler asíncrono necesita `asyncHandler`.
- **Seguridad:** a fecha de este ADR, `npm audit` marca `mongodb@6` con dos avisos y no hay versión 6.x corregida:
  [validación SRV](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c) (`mongodb+srv://`) y
  [OIDC](https://github.com/advisories/GHSA-c5cf-gf4q-92vj). Esta API usa `mongodb://` sin OIDC, así que no utiliza esas
  funciones. Antes de conectarla a un servicio con `mongodb+srv://`, como Atlas, hay que revisar esta decisión.
