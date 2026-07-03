/**
 * Website/public listing visibility — verified properties only after scheduled publish time.
 * Do not use PropertyService.getAllProperties (admin shares that path without this filter).
 */

/** Properties that are verified and visible on the public site right now */
function getPublicPropertyVisibilityFilter() {
    const now = new Date();
    return {
        $or: [
            { scheduleOption: { $ne: 'schedule' } },
            { scheduleOption: { $exists: false } },
            { scheduledDate: null },
            { scheduledDate: { $exists: false } },
            { scheduledDate: { $lte: now } },
        ],
    };
}

/** Base filter: verified + past scheduled time (if any) */
function buildVerifiedPublicPropertyQuery(extraAnd = []) {
    const clauses = [{ status: 'verified' }, getPublicPropertyVisibilityFilter()];
    if (extraAnd.length) clauses.push(...extraAnd);
    return { $and: clauses };
}

module.exports = {
    getPublicPropertyVisibilityFilter,
    buildVerifiedPublicPropertyQuery,
};
