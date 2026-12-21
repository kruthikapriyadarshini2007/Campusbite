export class ApiError extends Error {
  constructor(statusCode, message, errors = undefined, code = undefined) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    if (errors !== undefined) {
      this.errors = errors;
    }
    if (code !== undefined) {
      this.code = code;
    }
    Error.captureStackTrace?.(this, this.constructor);
  }
}
