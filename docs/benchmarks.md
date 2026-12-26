# Benchmarks

Medidas reales del 2026-12-26, contra MongoDB local. Se repiten con `npm run bench` (unos 50 s).

## Método

- **Equipo:** Intel Core i7-1065G7, Windows 11, Node v24.18.0 y MongoDB 8.2.1 en `127.0.0.1`.
- **Script:** `scripts/benchmark.mjs`, sobre `tasks_test`. Se niega a borrar datos si la base no termina en `_test`.
- **Endpoints:** 100 peticiones de calentamiento y 500 medidas, en serie, por HTTP real con conexión keep-alive.
- **Referencia:** un servidor HTTP vacío, sin Express ni MongoDB, para saber cuánto cuesta la petición en este equipo.
- **Conexión:** 200 consultas `findOne` con un cliente compartido y 200 abriendo y cerrando un cliente cada vez.

## Resultados

| Endpoint | p50 (ms) | p95 (ms) |
|---|---:|---:|
| Servidor HTTP vacío (referencia) | 4,90 | 7,56 |
| `GET /health` | 7,76 | 10,89 |
| `GET /tasks` (100 tareas) | 14,34 | 19,28 |
| `GET /tasks/:id` | 8,59 | 13,49 |
| `PUT /tasks/:id` | 8,65 | 13,25 |
| `POST /tasks` | 7,77 | 9,65 |
| `DELETE /tasks/:id` | 6,69 | 9,70 |

| Conexión a MongoDB | p50 (ms) | p95 (ms) |
|---|---:|---:|
| **Cliente compartido** (diseño elegido) | **0,79** | **1,71** |
| Un cliente por petición | 16,69 | 21,20 |

## Conclusión

- **Compartir el cliente es la decisión correcta:** abrir uno por petición multiplica la consulta por 21 (p50) y costaría
  más que toda la petición HTTP a `GET /tasks/:id`.
- En las operaciones sobre una sola tarea, más de la mitad de la latencia es el coste HTTP del equipo.
- `GET /tasks` es el más lento y devuelve todas las tareas: si la colección crece, hará falta paginar.

## Un error de medición corregido

La primera versión usaba `fetch` y daba unos 15 ms en **todos** los endpoints, incluido `/health`. No cuadraba con los
0,79 ms de la consulta directa. Un servidor vacío medido con `fetch` también daba 14,9 ms, frente a 5,2 ms con `node:http`:
se estaba midiendo el cliente. El script usa ahora `node:http` e incluye la fila de referencia.

## Límites

- Cliente, API y base de datos comparten equipo: no hay red real.
- Las peticiones van en serie: mide latencia, no capacidad con usuarios concurrentes.
- «Un cliente por petición» incluye el `ping` que hace `connectToDatabase()`.
- Es una sola ejecución en un portátil con otros programas abiertos. Valen las proporciones más que los valores absolutos.
