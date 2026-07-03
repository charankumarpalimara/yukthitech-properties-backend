/**
 * Build Open Graph / share metadata from property document (website API shape).
 */

function formatInr(amount) {
  if (amount == null || amount === '') return null;
  const n = Number(amount);
  if (Number.isNaN(n)) return null;
  return `₹${n.toLocaleString('en-IN')}`;
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveImageUrl(property) {
  const raw =
    property?.media?.poster ||
    property?.media?.photos?.[0] ||
    null;
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const apiBase = (process.env.API_PUBLIC_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  return apiBase ? `${apiBase}${path}` : raw;
}

function getTypeLine(property) {
  const bhk = property?.specifications?.bhkConfig;
  const typeName = property?.propertyType?.name;
  const bhkLabel = bhk ? `${bhk} BHK` : null;
  return [bhkLabel, typeName].filter(Boolean).join(' ') || typeName || null;
}

function getLocation(property) {
  const city = property?.address?.city;
  const state = property?.address?.state;
  return [city, state].filter(Boolean).join(', ') || null;
}

function getArea(property) {
  const specs = property?.specifications || {};
  const area = specs.totalArea || specs.builtUpArea || specs.plotArea;
  const unit = specs.totalAreaUnit || specs.plotAreaUnit || '';
  if (!area) return null;
  return `${area}${unit ? ` ${unit}` : ''}`.trim();
}

function buildDescription(property) {
  const parts = [
    getTypeLine(property),
    formatInr(property?.financials?.totalPrice),
    getArea(property),
    getLocation(property),
    property?.financials?.propertyStatus,
  ].filter(Boolean);

  return parts.join(' · ') || 'View verified property details on Sherla Properties';
}

/**
 * @param {object} property - lean property from DB
 * @param {{ siteOrigin?: string }} options
 */
function buildPropertyShareMeta(property, options = {}) {
  const siteOrigin = (options.siteOrigin || process.env.WEBSITE_URL || process.env.CLIENT_URL || '')
    .replace(/\/$/, '');
  const slug = property?.slug || String(property?._id || '');
  const title = property?.projectName || property?.title || 'Property';
  const description = buildDescription(property);
  const image = resolveImageUrl(property);
  const pageUrl = siteOrigin ? `${siteOrigin}/property/${slug}` : `/property/${slug}`;
  const ogPageUrl = options.ogPageUrl || pageUrl;

  return {
    title: `${title} | Sherla Properties`,
    shortTitle: title,
    description,
    image,
    url: pageUrl,
    ogPageUrl,
    type: 'website',
  };
}

function renderPropertyOgHtml(meta) {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const image = escapeHtml(meta.image);
  const pageUrl = escapeHtml(meta.url);
  const ogUrl = escapeHtml(meta.ogPageUrl || meta.url);

  return `<!DOCTYPE html>
<html lang="en" prefix="og: https://ogp.me/ns#">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:type" content="${escapeHtml(meta.type)}" />
  <meta property="og:site_name" content="Sherla Properties" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${ogUrl}" />
  ${image ? `<meta property="og:image" content="${image}" />
  <meta property="og:image:secure_url" content="${image}" />
  <meta property="og:image:type" content="image/jpeg" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  ${image ? `<meta name="twitter:image" content="${image}" />` : ''}
  <meta http-equiv="refresh" content="0;url=${pageUrl}" />
  <link rel="canonical" href="${pageUrl}" />
</head>
<body>
  <p><a href="${pageUrl}">${title}</a></p>
  <script>window.location.replace(${JSON.stringify(meta.url)});</script>
</body>
</html>`;
}

module.exports = {
  buildPropertyShareMeta,
  renderPropertyOgHtml,
  buildDescription,
};
