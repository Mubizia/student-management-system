// Error taxonomy shared by all modules (contracts/modules.md).

export class AppError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor({ fieldErrors = {}, code } = {}, message = 'Please fix the problems highlighted below.') {
    super(message, { fieldErrors, code });
    this.fieldErrors = fieldErrors;
    this.code = code;
  }
}

export class NotFoundError extends AppError {
  constructor({ entity, id }) {
    super(`That ${entity} could not be found. It may have been deleted.`, { entity, id });
  }
}

export class ConflictError extends AppError {
  constructor({ reason }) {
    super(reason, { reason });
  }
}

export class StorageFullError extends AppError {
  constructor({ usage } = {}) {
    super(
      'Storage on this device is full, so the change was not saved. Export a backup from Settings, then remove old records.',
      { usage },
    );
  }
}

export class StorageCorruptError extends AppError {
  constructor({ key }) {
    super(`Saved data "${key}" could not be read.`, { key });
  }
}

export class ImportError extends AppError {
  constructor({ problems }) {
    super('This backup file cannot be imported.', { problems });
    this.problems = problems;
  }
}
