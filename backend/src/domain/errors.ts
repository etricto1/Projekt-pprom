export class DomainError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, code = "DOMAIN_ERROR", statusCode = 400, details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, "NOT_FOUND", 404, details);
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, "VALIDATION_ERROR", 400, details);
  }
}

export class InsufficientStockError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, "INSUFFICIENT_STOCK", 409, details);
  }
}

export class ConflictError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, "CONFLICT", 409, details);
  }
}

export class ForbiddenOperationError extends DomainError {
  constructor(message: string, details?: unknown) {
    super(message, "FORBIDDEN_OPERATION", 403, details);
  }
}
