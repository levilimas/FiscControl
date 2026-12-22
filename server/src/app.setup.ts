import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ProblemFilter } from './shared/http/problem.filter';
import { sameOriginOnly } from './shared/http/same-origin';

/** Usado pelo main.ts e pelos testes e2e, para os dois subirem o mesmo app. */
export function setupApp(app: INestApplication) {
  app.use(sameOriginOnly);
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ProblemFilter());

  if (process.env.NODE_ENV === 'production') return;

  const config = new DocumentBuilder()
    .setTitle('FiscControl')
    .setVersion('1')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () =>
    SwaggerModule.createDocument(app, config),
  );
}
