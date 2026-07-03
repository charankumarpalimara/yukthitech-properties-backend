import type { Types } from 'mongoose';
import type { Request } from 'express';
import ErrorResponse from '../utils/errorResponse';

/** Authenticated principal attached by protect / protectAdmin middleware. */
export interface AuthPrincipal {
  _id: Types.ObjectId;
  id: string;
  type?: string;
  isActive?: boolean;
  fcmToken?: string | null;
  roleId?: { permissions?: string[]; isActive?: boolean };
  save(): Promise<unknown>;
}

export interface AuthenticatedRequest extends Request {
  user: AuthPrincipal;
}

export function assertAuthenticated(
  req: Request,
): asserts req is AuthenticatedRequest {
  if (!req.user) {
    throw new ErrorResponse('Not authorized', 401);
  }
}

export function getAuthUser(req: Request): AuthPrincipal {
  assertAuthenticated(req);
  return req.user;
}

export type QueryRecord = Record<string, string | string[] | undefined>;

export function queryString(
  query: QueryRecord,
  key: string,
  fallback = '',
): string {
  const value = query[key];
  if (value == null) return fallback;
  return Array.isArray(value) ? (value[0] ?? fallback) : String(value);
}
