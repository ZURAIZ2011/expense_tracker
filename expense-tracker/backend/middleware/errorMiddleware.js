/**
 * middleware/errorMiddleware.js — Centralized Error Handling (Express + Mongoose)
 */

export class AppError extends Error {
  constructor(message, statusCode = 500, fields = null) {
    super(message);
    this.statusCode = statusCode;
    if (fields) this.fields = fields;
  }
}

export function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let fields = err.fields || null;

  // Invalid JSON syntax in request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload in request body.';
  }

  // Mongoose validation error
  if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Validation failed.';
    fields = {};
    for (const [key, detail] of Object.entries(err.errors)) {
      if (detail.name === 'CastError' && key === 'date') {
        fields[key] = 'Date must be a valid date.';
      } else if (detail.name === 'CastError' && key === 'amount') {
        fields[key] = 'Amount must be a valid positive number.';
      } else {
        fields[key] = detail.message;
      }
    }
  }

  // Mongoose CastError (e.g., malformed ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${err.path}: ${err.value}`;
  }

  // MongoDB duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    message = 'Duplicate value violates a unique constraint.';
  }

  const payload = {
    success: false,
    message,
  };

  if (fields) {
    payload.errors = fields;
  }

  if (process.env.NODE_ENV === 'development' && statusCode >= 500) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}
