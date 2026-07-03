/**
 * Normalize a query value that may be a string, comma-separated string, or array.
 */
function parseRepeatedQueryParam(value) {
    if (value === undefined || value === null || value === '') return [];
    const list = Array.isArray(value) ? value : [value];
    return list
        .flatMap((item) => String(item).split(','))
        .map((item) => item.trim())
        .filter(Boolean);
}

/**
 * Read repeated query keys (e.g. bhk=1&bhk=2) reliably from the request.
 * Uses the raw query string so Express/query parser cannot drop duplicates.
 */
function getRepeatedQueryParam(req, key) {
    if (!req || !key) return [];

    try {
        const queryString = (req.originalUrl || req.url || '').split('?')[1] || '';
        if (queryString) {
            const fromRaw = new URLSearchParams(queryString).getAll(key);
            if (fromRaw.length > 0) {
                return parseRepeatedQueryParam(fromRaw);
            }
        }
    } catch {
        /* fall through */
    }

    return parseRepeatedQueryParam(req.query?.[key]);
}

module.exports = {
    parseRepeatedQueryParam,
    getRepeatedQueryParam,
};
