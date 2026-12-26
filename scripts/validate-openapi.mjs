// Valida openapi.yaml contra la especificación OpenAPI 3.0 y resuelve todas sus referencias.
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';

const specPath = fileURLToPath(new URL('../openapi.yaml', import.meta.url));

try {
  const spec = await SwaggerParser.validate(specPath);
  const paths = Object.keys(spec.paths);
  console.log(`openapi.yaml es válido (OpenAPI ${spec.openapi}, ${paths.length} rutas: ${paths.join(', ')})`);
} catch (error) {
  console.error(`openapi.yaml no es válido: ${error.message}`);
  process.exitCode = 1;
}
