import type { Types } from 'mongoose';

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

declare global {
  namespace Express {
    interface Request {
      user?: AuthPrincipal;
      authType?: 'admin';
      permissions?: string[] | null;
    }
  }
}

export type AsyncRequestHandler<
  Params = Record<string, string>,
  ResBody = unknown,
  ReqBody = Record<string, unknown>,
  ReqQuery = Record<string, unknown>,
> = import('express').RequestHandler<Params, ResBody, ReqBody, ReqQuery>;

export {};
