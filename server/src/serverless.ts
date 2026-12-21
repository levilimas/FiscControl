import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Express, Request, Response } from 'express';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';

let ready: Promise<Express> | undefined;

async function start(): Promise<Express> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Sem isso, uma falha ao iniciar derruba o processo em vez de lançar.
    abortOnError: false,
  });
  setupApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance();
}

/** O app sobe uma vez por instância; se falhar, a próxima requisição tenta. */
export default async function handler(request: Request, response: Response) {
  ready ??= start();
  let express: Express;
  try {
    express = await ready;
  } catch (error) {
    ready = undefined;
    throw error;
  }
  express(request, response);
}
