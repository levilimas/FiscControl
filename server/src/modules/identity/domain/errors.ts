import { DomainError } from '../../../shared/domain-error';

export class EmailInUseError extends DomainError {
  readonly code = 'email-in-use';
  constructor() {
    super('Este e-mail já está cadastrado');
  }
}

export class InvalidCredentialsError extends DomainError {
  readonly code = 'invalid-credentials';
  constructor() {
    super('E-mail ou senha incorretos');
  }
}

export class InvalidSessionError extends DomainError {
  readonly code = 'invalid-session';
  constructor() {
    super('Sessão inválida ou expirada');
  }
}

export class WrongPasswordError extends DomainError {
  readonly code = 'wrong-password';
  constructor() {
    super('A senha atual está incorreta');
  }
}

export class InvalidPasswordError extends DomainError {
  readonly code = 'invalid-password';
}
