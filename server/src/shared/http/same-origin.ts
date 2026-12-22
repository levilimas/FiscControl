import type { NextFunction, Request, Response } from 'express';

const READ_ONLY = ['GET', 'HEAD', 'OPTIONS'];

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null", de iframe isolado
  }
}

function isForeign(request: Request): boolean {
  const site = request.headers['sec-fetch-site'];
  if (site) return site !== 'same-origin' && site !== 'none';
  // Navegador antigo só manda Origin. Sem nenhum dos dois, não é navegador.
  const { origin, host } = request.headers;
  return origin !== undefined && originHost(origin) !== host;
}

/**
 * SameSite impede o envio do cookie, mas não que um formulário de outro site
 * grave um: sem isto, a vítima poderia ser logada na conta do atacante.
 */
export function sameOriginOnly(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  if (READ_ONLY.includes(request.method) || !isForeign(request)) return next();
  response
    .status(403)
    .type('application/problem+json')
    .send(
      JSON.stringify({ type: 'about:blank', title: 'Forbidden', status: 403 }),
    );
}
