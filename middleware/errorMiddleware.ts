import type { Request, Response, NextFunction } from 'express';
import type { MongoError } from 'mongodb';
import ErrorResponse from '../utils/errorResponse';
import { getErrorMessage } from '../types/helpers';

interface MongooseCastError extends Error {
  name: 'CastError';
  path?: string;
  value?: unknown;
}

interface MongooseValidationError extends Error {
  name: 'ValidationError';
  errors: Record<string, { message: string }>;
}

interface DuplicateKeyError extends Error {
  code?: number;
  keyValue?: Record<string, unknown>;
}

const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  let error = err instanceof ErrorResponse
    ? err
    : new ErrorResponse(getErrorMessage(err), 500);

  if (err instanceof Error) {
    console.error(err.stack ?? err);
  } else {
    console.error(err);
  }

  const e = err as MongooseCastError & MongooseValidationError & DuplicateKeyError & {
    status?: number;
    type?: string;
    code?: string;
  };

  if (e.name === 'CastError') {
    const message =
      e.path === '_id'
        ? `Resource not found with id of ${String(e.value)}`
        : `Invalid value for field ${e.path}: ${String(e.value)}`;
    error = new ErrorResponse(message, 400);
  }

  if (e.code === 11000 && e.keyValue) {
    const field = Object.keys(e.keyValue)[0] ?? 'field';
    error = new ErrorResponse(`Duplicate value entered for ${field} field.`, 400);
  }

  if (e.name === 'ValidationError' && e.errors) {
    const message = Object.values(e.errors).map((v) => v.message);
    error = new ErrorResponse(message, 400);
  }

  if (
    e.status === 413 ||
    e.type === 'entity.too.large' ||
    /entity too large|payload too large|field value too long/i.test(getErrorMessage(err))
  ) {
    error = new ErrorResponse(
      'Upload is too large. Reduce file sizes or save the form in smaller steps.',
      413,
    );
  }

  if (e.name === 'MulterError' || /file format|not allowed/i.test(getErrorMessage(err))) {
    let message = getErrorMessage(err) || 'File upload failed';
    if (/format/i.test(message)) message = 'Invalid image format. Use JPG, PNG, WebP, or SVG.';
    const sizeCodes = ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE', 'LIMIT_PART_COUNT', 'LIMIT_FILE_COUNT'];
    const statusCode = sizeCodes.includes(e.code ?? '') ? 413 : 400;
    error = new ErrorResponse(message, statusCode);
  }

  res.status(error.statusCode || 500).json({
    success: false,
    error: error.message || 'Server Error',
  });
};

export default errorHandler;
