const Wishlist = require('../models/wishlist.model');
const PropertyShare = require('../models/propertyShare.model');

/**
 * Attach wishlistCount and shareCount to an array of property objects.
 */
exports.attachEngagementCounts = async (properties = []) => {
    if (!properties?.length) return properties;

    const propertyIds = properties.map((p: Record<string, unknown>) => p._id).filter(Boolean);
    if (!propertyIds.length) return properties;

    const [wishlistCounts, shareCounts] = await Promise.all([
        Wishlist.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ]),
        PropertyShare.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ])
    ]);

    const wishlistMap = {};
    wishlistCounts.forEach((item) => {
        wishlistMap[item._id.toString()] = item.count;
    });

    const shareMap = {};
    shareCounts.forEach((item) => {
        shareMap[item._id.toString()] = item.count;
    });

    return properties.map((p: Record<string, unknown>) => ({
        ...p,
        wishlistCount: wishlistMap[p._id.toString()] || 0,
        shareCount: shareMap[p._id.toString()] || 0
    }));
};

exports.getEngagementCountsForProperty = async (propertyId) => {
    if (!propertyId) {
        return { wishlistCount: 0, shareCount: 0 };
    }

    const [wishlistCount, shareCount] = await Promise.all([
        Wishlist.countDocuments({ propertyId }),
        PropertyShare.countDocuments({ propertyId })
    ]);

    return { wishlistCount, shareCount };
};
