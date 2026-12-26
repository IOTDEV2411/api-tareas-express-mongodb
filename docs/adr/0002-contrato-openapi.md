# ADR 0002: `openapi.yaml` (OpenAPI 3.0.3) como contrato, escrito a mano y verificado con tests

- **Estado:** aceptada
- **Fecha:** 2026-12-26

## Contexto

`PROMPT.md` pide una especificación OpenAPI 3.0.3 como fuente única de verdad del contrato HTTP. El riesgo habitual es que
el documento y el código se separen con el tiempo sin que nadie lo note.

## Opciones

| Opción | A favor | En contra |
|---|---|---|
| Generarla desde comentarios en el código | Cerca de las rutas | El contrato queda repartido y depende del código |
| `express-openapi-validator` | Valida las peticiones automáticamente | Oculta la validación, que es parte de lo que se quiere aprender |
| **Fichero a mano + tests de contrato** | Legible, revisable y sin magia | Hay que actualizar dos sitios |

## Decisión

- `openapi.yaml` se escribe a mano en la raíz y `src/app.js` lo carga al arrancar.
- Se publica en `GET /openapi.json` y, con Swagger UI, en `GET /docs/`.
- `src/validation.js` sigue siendo explícito.
- `src/__tests__/openapi.test.js` impide que se separen: compara las rutas declaradas con las de Express y provoca **cada
  código de respuesta declarado** (20 combinaciones) para validar su cuerpo contra el esquema.

## Consecuencias

- Añadir una ruta o un código sin documentarlo, o al revés, rompe los tests.
- Las reglas de entrada están en dos sitios (`openapi.yaml` y `src/validation.js`). Los tests comparan las respuestas, pero
  no garantizan que ambas reglas sean idénticas.
- El test de rutas lee `app._router`, una propiedad interna de Express 4: habría que adaptarlo al pasar a Express 5.
- Swagger UI debe abrirse en `http://127.0.0.1:3001/docs/`. Desde `localhost` sería otro origen y, sin CORS, «Try it out»
  fallaría.
