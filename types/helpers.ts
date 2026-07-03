import type { Request, Response, NextFunction } from 'express';

export type ExpressHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => void | Promise<void>;

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown error';
}
