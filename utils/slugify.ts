interface BuildUniqueSlugOptions {
  excludeId?: unknown;
  fallback?: string;
}

type SlugModel = {
  findOne: (query: Record<string, unknown>) => {
    select: (fields: string) => { lean: () => Promise<{ _id?: unknown } | null> };
  };
};

function slugify(text: unknown): string {
  if (!text || typeof text !== 'string') return '';
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function buildUniqueSlug(
  Model: SlugModel,
  text: string,
  options: BuildUniqueSlugOptions = {},
): Promise<string> {
  const { excludeId = null, fallback = 'item' } = options;
  let base = slugify(text);
  if (!base) base = fallback;

  let slug = base;
  let suffix = 1;

  while (true) {
    const query: Record<string, unknown> = { slug };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const exists = await Model.findOne(query).select('_id').lean();
    if (!exists) return slug;

    suffix += 1;
    slug = `${base}-${suffix}`;
  }
}

export { slugify, buildUniqueSlug };
