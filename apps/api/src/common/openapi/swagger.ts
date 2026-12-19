import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/**
 * Generates the OpenAPI document from the app's controllers and their schemas.
 *
 * @param app - The initialised application.
 * @returns The OpenAPI 3 document.
 */
export function createOpenApiDocument(app: NestFastifyApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Cartizen API')
    .setDescription('REST API for the Cartizen storefront, admin and integrations.')
    .setVersion('1.0.0')
    .build();
  return SwaggerModule.createDocument(app, config);
}

/**
 * Serves Swagger UI at /api/docs and the raw spec at /api/docs/openapi.json.
 * Called outside production only.
 *
 * @param app - The application to add the routes to.
 * @returns Nothing; the routes are registered on the app.
 */
export function setupSwagger(app: NestFastifyApplication): void {
  SwaggerModule.setup('api/docs', app, createOpenApiDocument(app), {
    jsonDocumentUrl: 'api/docs/openapi.json',
  });
}
