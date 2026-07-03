const SubscriptionPlansHistory = require('../models/subscriptionPlanHistory.model');

const PREMIUM_PROPERTIES_SLUG = 'premium-properties';
const FEATURED_PROPERTIES_SLUG = 'featured-properties';
const TOP_BUDGET_PROPERTIES_SLUG = 'top-budget-properties';

const SUBSCRIPTION_LISTING_SLUGS = new Set([PREMIUM_PROPERTIES_SLUG, FEATURED_PROPERTIES_SLUG]);

const SUBSCRIPTION_SECTION_META = {
    [PREMIUM_PROPERTIES_SLUG]: {
        name: 'Premium Properties',
        subtitle: 'Verified listings from sellers on premium subscription plans',
        sectionKey: 'premium_listing',
        listingType: 'premium_listing',
    },
    [FEATURED_PROPERTIES_SLUG]: {
        name: 'Featured Properties',
        subtitle: 'Verified listings from featured plans and standard sellers',
        sectionKey: 'featured_listing',
        listingType: 'featured_listing',
    },
};

const TOP_BUDGET_SECTION_META = {
    _id: TOP_BUDGET_PROPERTIES_SLUG,
    slug: TOP_BUDGET_PROPERTIES_SLUG,
    name: 'Top Budget Properties',
    subtitle: 'Highest priced verified listings from all properties',
    type: 'top_budget_listing',
    sectionKey: 'top_budget_properties',
    priority: -1.5,
    isActive: true,
};

function isSubscriptionListingSlug(slug: string) {
    return SUBSCRIPTION_LISTING_SLUGS.has(String(slug || '').toLowerCase());
}

function isTopBudgetSectionSlug(slug: string) {
    return String(slug || '').toLowerCase() === TOP_BUDGET_PROPERTIES_SLUG;
}

/**
 * User IDs with active regular plan and premium_listing placement (one per user).
 */
async function resolvePremiumSubscriberUserIds(now = new Date()) {
    const activeSubs = await SubscriptionPlansHistory.find({
        status: 'active',
        paymentStatus: 'success',
        'plan.planType': 'regular',
        startDate: { $lte: now },
        endDate: { $gte: now },
    })
        .sort({ endDate: -1 })
        .select('userId plan.listingPlacement')
        .lean();

    const premiumUserIds = [];
    const seenUsers = new Set();

    activeSubs.forEach((sub: Record<string, unknown>) => {
        const uid = String(sub.userId);
        if (seenUsers.has(uid)) return;
        seenUsers.add(uid);
        const plan = sub.plan as { listingPlacement?: string } | undefined;
        if (plan?.listingPlacement === 'premium_listing') {
            premiumUserIds.push(sub.userId);
        }
    });

    return premiumUserIds;
}

function getSubscriptionSectionMeta(slug: string) {
    const key = String(slug || '').toLowerCase() as keyof typeof SUBSCRIPTION_SECTION_META;
    return SUBSCRIPTION_SECTION_META[key] || null;
}

module.exports = {
    PREMIUM_PROPERTIES_SLUG,
    FEATURED_PROPERTIES_SLUG,
    TOP_BUDGET_PROPERTIES_SLUG,
    SUBSCRIPTION_LISTING_SLUGS,
    SUBSCRIPTION_SECTION_META,
    TOP_BUDGET_SECTION_META,
    isSubscriptionListingSlug,
    isTopBudgetSectionSlug,
    resolvePremiumSubscriberUserIds,
    getSubscriptionSectionMeta,
};
