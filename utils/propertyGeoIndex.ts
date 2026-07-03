import { getErrorMessage } from '../types/helpers';
import mongoose from 'mongoose';

/** GeoJSON field used by $geoNear on Property documents */
export const PROPERTY_GEO_INDEX_KEY = 'address.location';

/**
 * Legacy schema put 2dsphere on `address.location.coordinates` instead of the
 * GeoJSON Point at `address.location`. Drop the duplicate so $geoNear works.
 */
export async function ensureSinglePropertyGeoIndex(): Promise<void> {
  const db = mongoose.connection?.db;
  if (!db) return;

  const coll = db.collection('properties');
  let indexes: { name?: string; key?: Record<string, unknown> }[];
  try {
    indexes = await coll.indexes();
  } catch {
    return;
  }

  const sphereIndexes = indexes.filter((idx) =>
    Object.values(idx.key ?? {}).some((v) => v === '2dsphere'),
  );

  if (sphereIndexes.length <= 1) return;

  for (const idx of sphereIndexes) {
    const key = idx.key ?? {};
    if ('address.location.coordinates' in key && idx.name) {
      try {
        await coll.dropIndex(idx.name);
        console.log(`[indexes] Dropped legacy property geo index: ${idx.name}`);
      } catch (err: unknown) {
        console.warn(
          `[indexes] Could not drop ${idx.name}:`,
          getErrorMessage(err),
        );
      }
    }
  }
}
