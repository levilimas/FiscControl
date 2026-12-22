import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { STATUS_CODES } from 'node:http';
import { DomainError } from '../domain-error';

const DOMAIN_STATUS: Record<string, number> = {
  'email-in-use': 409,
  'invalid-credentials': 401,
  'invalid-session': 401,
  'invalid-password': 400,
  'wrong-password': 400,
  'too-many-attempts': 429,
  'not-found': 404,
  'account-in-use': 409,
  'idempotency-key-reused': 409,
  'unreadable-entry': 422,
};

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const problem = this.toProblem(error);
    response
      .status(problem.status)
      .type('application/problem+json')
      .send(JSON.stringify(problem));
  }

  private toProblem(error: unknown) {
    if (error instanceof DomainError) {
      return {
        type: `/errors/${error.code}`,
        title: error.message,
        status: DOMAIN_STATUS[error.code] ?? 400,
      };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const body = error.getResponse();
      const messages =
        typeof body === 'object' && 'message' in body ? body.message : null;
      return {
        type: 'about:blank',
        title: STATUS_CODES[status] ?? 'Erro',
        status,
        ...(Array.isArray(messages) ? { errors: messages as string[] } : {}),
      };
    }
    // Erros do body-parser (JSON malformado, corpo grande) trazem o status.
    const status = (error as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return { type: 'about:blank', title: STATUS_CODES[status], status };
    }
    this.logger.error(error instanceof Error ? error.stack : String(error));
    return { type: 'about:blank', title: 'Internal Server Error', status: 500 };
  }
}
