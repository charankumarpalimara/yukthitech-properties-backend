/**
 * Shared MongoDB filter builders for property listing queries.
 * Must stay aligned with generateDynamicFilters() in filterHelper.js.
 */

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Normalize a BHK filter value from query/UI (e.g. "3", "3 BHK", 3) to a digit string.
 */
exports.normalizeBhkValue = (value: unknown) => {
    if (value === undefined || value === null || value === '') return '';
    const str = value.toString().trim();
    const num = str.match(/\d+/)?.[0];
    return num || str.replace(/\s*bhk\s*/gi, '').trim();
};

/**
 * Build MongoDB $or filter for BHK / bedrooms (matches specifications.bhkConfig).
 */
exports.buildBhkMongoFilter = (bhk) => {
    if (!bhk) return null;

    const bhkValues = (Array.isArray(bhk) ? bhk : [bhk])
        .flatMap((v) => String(v).split(','))
        .map((v) => v.trim())
        .filter(Boolean);

    const bhkFilters = [];
    const seen = new Set();

    const pushFilter = (filter) => {
        const key = JSON.stringify(filter);
        if (seen.has(key)) return;
        seen.add(key);
        bhkFilters.push(filter);
    };

    bhkValues.forEach((raw) => {
        if (raw.includes('+')) {
            const fourPlusFlat = ['4 BHK', '5 BHK', '6 BHK', '7 BHK', '8 BHK', '9 BHK', '10 BHK'].map(
                (key) => ({
                    [`specifications.flatSizes.${key}`]: { $exists: true, $nin: [null, ''] }
                })
            );
            pushFilter({
                $or: [
                    {
                        'specifications.bhkConfig': {
                            $regex: /(?:^|[\s,])(?:[4-9]|\d{2,})(?:\s|,|\s*BHK|$)/i
                        }
                    },
                    ...fourPlusFlat
                ]
            });
            return;
        }

        if (/\bRK\b/i.test(raw)) {
            pushFilter({ 'specifications.bhkConfig': { $regex: /1\s*RK/i } });
            return;
        }

        const matchVal = exports.normalizeBhkValue(raw);
        if (!matchVal) return;

        const configRegex = new RegExp(
            `(^|[\\s,])${escapeRegex(matchVal)}(\\s*BHK|,|$)`,
            'i'
        );
        const flatSizeKey = `${matchVal} BHK`;

        // bhkConfig text and/or project flatSizes.{n} BHK
        pushFilter({
            $or: [
                { 'specifications.bhkConfig': { $regex: configRegex } },
                {
                    [`specifications.flatSizes.${flatSizeKey}`]: {
                        $exists: true,
                        $nin: [null, '']
                    }
                }
            ]
        });
    });

    if (bhkFilters.length === 0) return null;
    return { $or: bhkFilters };
};

/**
 * Aggregation expression for numeric property area (sq yd / sqft — digits only).
 * Same field priority as filterHelper.js area extraction.
 */
exports.getPropertyAreaAggregationExpr = () => {
    const rawArea = {
        $ifNull: [
            '$specifications.builtUpArea',
            {
                $ifNull: [
                    '$specifications.superBuiltUpArea',
                    {
                        $ifNull: [
                            '$specifications.totalArea',
                            { $ifNull: ['$specifications.plotArea', '0'] }
                        ]
                    }
                ]
            }
        ]
    };

    return {
        $convert: {
            input: {
                $replaceAll: {
                    input: {
                        $replaceAll: {
                            input: {
                                $replaceAll: {
                                    input: {
                                        $replaceAll: {
                                            input: rawArea,
                                            find: ' Sq. Yards',
                                            replacement: ''
                                        }
                                    },
                                    find: 'Sq. Yards',
                                    replacement: ''
                                }
                            },
                            find: ' sqft',
                            replacement: ''
                        }
                    },
                    find: ' Sqft',
                    replacement: ''
                }
            },
            to: 'double',
            onError: 0,
            onNull: 0
        }
    };
};

/**
 * Build $expr filter for min/max area range.
 */
exports.buildAreaMongoExprFilter = (minArea, maxArea) => {
    if (!minArea && !maxArea) return null;

    const areaExpr = exports.getPropertyAreaAggregationExpr();
    const conditions = [];
    if (minArea) conditions.push({ $gte: [areaExpr, Number(minArea)] });
    if (maxArea) conditions.push({ $lte: [areaExpr, Number(maxArea)] });

    return { $expr: { $and: conditions } };
};
