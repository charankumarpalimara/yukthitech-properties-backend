import type { Types } from 'mongoose';

export type ObjectIdLike = Types.ObjectId | string;

/** Lean query results strip Mongoose document methods. */
export type LeanDoc<T> = T extends Types.ObjectId
  ? T
  : T extends Date
    ? T
    : T extends Array<infer U>
      ? Array<LeanDoc<U>>
      : T extends object
        ? { [K in keyof T]: LeanDoc<T[K]> }
        : T;
