const User = require('../models/user.model');
const Property = require('../models/property.model');
const SubscriptionPlanHistory = require('../models/subscriptionPlanHistory.model');
const Transaction = require('../models/transaction.model');

const MONTHS_TO_SHOW = 12;

function startOfMonth(date: Date | string) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date, n) {
    return new Date(date.getFullYear(), date.getMonth() + n, 1);
}

function formatTimeAgo(date: Date | string) {
    const now = new Date();
    const diffInMinutes = Math.floor((now - new Date(date)) / (1000 * 60));

    if (diffInMinutes < 1) return 'Just now';
    if (diffInMinutes < 60) return `${diffInMinutes} minutes ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} hours ago`;
    return `${Math.floor(diffInMinutes / 1440)} days ago`;
}

function calcTrend(current, previous) {
    if (!previous || previous === 0) {
        if (current > 0) return { change: '+100%', trend: 'up' };
        return { change: '0%', trend: 'neutral' };
    }
    const pct = ((current - previous) / previous) * 100;
    const abs = Math.abs(pct).toFixed(1);
    return {
        change: `${pct >= 0 ? '+' : '-'}${abs}%`,
        trend: pct > 0 ? 'up' : pct < 0 ? 'down' : 'neutral',
    };
}

function buildMonthSeries(aggregationRows, valueKey) {
    const now = new Date();
    const map = new Map();

    aggregationRows.forEach((row) => {
        const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
        map.set(key, row[valueKey] || 0);
    });

    const series = [];
    for (let i = MONTHS_TO_SHOW - 1; i >= 0; i--) {
        const d = addMonths(startOfMonth(now), -i);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        series.push({
            month: d.toLocaleString('default', { month: 'short' }),
            [valueKey]: map.get(key) || 0,
        });
    }
    return series;
}

async function getKpis() {
    const now = new Date();
    const thisMonthStart = startOfMonth(now);
    const lastMonthStart = addMonths(thisMonthStart, -1);

    const [
        totalBuyers,
        totalSellers,
        totalProperties,
        verifiedProperties,
        draftProperties,
        totalRevenueAgg,
        revenueThisMonthAgg,
        revenueLastMonthAgg,
        buyersThisMonth,
        buyersLastMonth,
        sellersThisMonth,
        sellersLastMonth,
        propertiesThisMonth,
        propertiesLastMonth,
    ] = await Promise.all([
        User.countDocuments({ type: 'buyer' }),
        User.countDocuments({ type: { $ne: 'buyer' } }),
        Property.countDocuments(),
        Property.countDocuments({ status: 'verified' }),
        Property.countDocuments({ status: 'draft' }),
        Transaction.aggregate([{ $match: { paymentStatus: 'success' } }, { $group: { _id: null, total: { $sum: '$price' } } }]),
        Transaction.aggregate([
            { $match: { paymentStatus: 'success', createdAt: { $gte: thisMonthStart } } },
            { $group: { _id: null, total: { $sum: '$price' } } },
        ]),
        Transaction.aggregate([
            { $match: { paymentStatus: 'success', createdAt: { $gte: lastMonthStart, $lt: thisMonthStart } } },
            { $group: { _id: null, total: { $sum: '$price' } } },
        ]),
        User.countDocuments({ type: 'buyer', createdAt: { $gte: thisMonthStart } }),
        User.countDocuments({ type: 'buyer', createdAt: { $gte: lastMonthStart, $lt: thisMonthStart } }),
        User.countDocuments({ type: { $ne: 'buyer' }, createdAt: { $gte: thisMonthStart } }),
        User.countDocuments({ type: { $ne: 'buyer' }, createdAt: { $gte: lastMonthStart, $lt: thisMonthStart } }),
        Property.countDocuments({ createdAt: { $gte: thisMonthStart } }),
        Property.countDocuments({ createdAt: { $gte: lastMonthStart, $lt: thisMonthStart } }),
    ]);

    const totalRevenue = totalRevenueAgg[0]?.total || 0;
    const revenueThisMonth = revenueThisMonthAgg[0]?.total || 0;
    const revenueLastMonth = revenueLastMonthAgg[0]?.total || 0;

    const buyerTrend = calcTrend(buyersThisMonth, buyersLastMonth);
    const sellerTrend = calcTrend(sellersThisMonth, sellersLastMonth);
    const propertyTrend = calcTrend(propertiesThisMonth, propertiesLastMonth);
    const revenueTrend = calcTrend(revenueThisMonth, revenueLastMonth);

    return [
        {
            id: 'total-users',
            label: 'Total Buyers',
            value: totalBuyers.toLocaleString('en-IN'),
            change: buyerTrend.change,
            trend: buyerTrend.trend,
            icon: 'users',
            color: 'blue',
        },
        {
            id: 'active-users',
            label: 'Total Sellers',
            value: totalSellers.toLocaleString('en-IN'),
            change: sellerTrend.change,
            trend: sellerTrend.trend,
            icon: 'users',
            color: 'green',
        },
        {
            id: 'total-properties',
            label: 'Live Properties',
            value: verifiedProperties.toLocaleString('en-IN'),
            subtitle: `${totalProperties.toLocaleString('en-IN')} total`,
            change: propertyTrend.change,
            trend: propertyTrend.trend,
            icon: 'building',
            color: 'purple',
        },
        {
            id: 'draft-properties',
            label: 'Draft Properties',
            value: draftProperties.toLocaleString('en-IN'),
            change: propertyTrend.change,
            trend: propertyTrend.trend,
            icon: 'chart',
            color: 'amber',
        },
        {
            id: 'total-revenue',
            label: 'Total Revenue',
            value: `₹${totalRevenue.toLocaleString('en-IN')}`,
            change: revenueTrend.change,
            trend: revenueTrend.trend,
            icon: 'rupee',
            color: 'yellow',
        },
    ];
}

async function getRevenueData() {
    const since = addMonths(startOfMonth(new Date()), -(MONTHS_TO_SHOW - 1));

    const monthlyData = await Transaction.aggregate([
        { $match: { paymentStatus: 'success', createdAt: { $gte: since } } },
        {
            $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                revenue: { $sum: '$price' },
                transactions: { $sum: 1 },
            },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const base = buildMonthSeries(monthlyData, 'revenue');
    const txMap = new Map(
        monthlyData.map((r) => [`${r._id.year}-${String(r._id.month).padStart(2, '0')}`, r.transactions])
    );

    const now = new Date();
    return base.map((row, i) => {
        const d = addMonths(startOfMonth(now), -(MONTHS_TO_SHOW - 1 - i));
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return {
            month: row.month,
            revenue: row.revenue,
            transactions: txMap.get(key) || 0,
        };
    });
}

async function getUserGrowthData() {
    const since = addMonths(startOfMonth(new Date()), -(MONTHS_TO_SHOW - 1));

    const monthlyGrowth = await User.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
            $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                users: { $sum: 1 },
            },
        },
        { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    return buildMonthSeries(monthlyGrowth, 'users');
}

async function getRecentActivity() {
    const [recentUsers, recentProperties, recentSubscriptions] = await Promise.all([
        User.find().sort({ createdAt: -1 }).limit(5).select('name type createdAt').lean(),
        Property.find()
            .sort({ createdAt: -1 })
            .limit(5)
            .select('projectName address.city createdAt')
            .lean(),
        SubscriptionPlanHistory.find()
            .sort({ createdAt: -1 })
            .limit(5)
            .populate('userId', 'name')
            .lean(),
    ]);

    const activities = [];

    recentUsers.forEach((user) => {
        activities.push({
            id: `user-${user._id}`,
            type: 'new_user',
            message: `New ${user.type || 'user'} ${user.name || 'member'} registered`,
            createdAt: user.createdAt,
            time: formatTimeAgo(user.createdAt),
        });
    });

    recentProperties.forEach((property) => {
        const city = property.address?.city || 'Unknown';
        activities.push({
            id: `property-${property._id}`,
            type: 'property',
            message: `New property "${property.projectName || 'Listing'}" added in ${city}`,
            createdAt: property.createdAt,
            time: formatTimeAgo(property.createdAt),
        });
    });

    recentSubscriptions.forEach((subscription) => {
        const planName = subscription.plan?.name || 'a plan';
        activities.push({
            id: `subscription-${subscription._id}`,
            type: 'subscription',
            message: `${subscription.userId?.name || 'A seller'} subscribed to ${planName}`,
            createdAt: subscription.createdAt,
            time: formatTimeAgo(subscription.createdAt),
        });
    });

    return activities
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 10)
        .map(({ createdAt, ...rest }) => rest);
}

async function getTopCities() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    const [cityStats, recentByCity, priorByCity] = await Promise.all([
        Property.aggregate([
            { $match: { status: 'verified', 'address.city': { $exists: true, $nin: [null, ''] } } },
            {
                $group: {
                    _id: '$address.city',
                    listings: { $sum: 1 },
                    totalValue: { $sum: { $ifNull: ['$financials.totalPrice', 0] } },
                },
            },
            { $sort: { listings: -1 } },
            { $limit: 10 },
        ]),
        Property.aggregate([
            { $match: { createdAt: { $gte: thirtyDaysAgo }, 'address.city': { $exists: true, $nin: [null, ''] } } },
            { $group: { _id: '$address.city', count: { $sum: 1 } } },
        ]),
        Property.aggregate([
            {
                $match: {
                    createdAt: { $gte: sixtyDaysAgo, $lt: thirtyDaysAgo },
                    'address.city': { $exists: true, $nin: [null, ''] },
                },
            },
            { $group: { _id: '$address.city', count: { $sum: 1 } } },
        ]),
    ]);

    const recentMap = Object.fromEntries(recentByCity.map((c) => [c._id, c.count]));
    const priorMap = Object.fromEntries(priorByCity.map((c) => [c._id, c.count]));

    return cityStats.map((city) => {
        const recent = recentMap[city._id] || 0;
        const prior = priorMap[city._id] || 0;
        const trend = calcTrend(recent, prior);
        return {
            city: city._id,
            listings: city.listings,
            revenue: `₹${(city.totalValue || 0).toLocaleString('en-IN')}`,
            growth: trend.change,
            growthTrend: trend.trend,
        };
    });
}

async function getSubscriptionPieData() {
    const subscriptionStats = await SubscriptionPlanHistory.aggregate([
        { $match: { paymentStatus: 'success' } },
        {
            $group: {
                _id: '$plan.planType',
                count: { $sum: 1 },
            },
        },
    ]);

    const regular = subscriptionStats.find((s) => s._id === 'regular')?.count || 0;
    const topup = subscriptionStats.find((s) => s._id === 'topup')?.count || 0;
    const other = subscriptionStats
        .filter((s) => s._id && s._id !== 'regular' && s._id !== 'topup')
        .reduce((sum, s) => sum + s.count, 0);

    const pieData = [
        { name: 'Regular', value: regular, color: '#3b82f6' },
        { name: 'Topup', value: topup, color: '#10b981' },
    ];

    if (other > 0) {
        pieData.push({ name: 'Other', value: other, color: '#94a3b8' });
    }

    return pieData.filter((d) => d.value > 0);
}

async function getExpiredSubscribers() {
    const currentDate = new Date();
    const activeUserIds = await SubscriptionPlanHistory.distinct('userId', { status: 'active' });

    const expired = await SubscriptionPlanHistory.find({
        status: 'expired',
        endDate: { $lt: currentDate },
        userId: { $nin: activeUserIds },
    })
        .populate('userId', 'name email mobile')
        .sort({ endDate: -1 })
        .limit(10)
        .lean();

    return expired;
}

function getRevenueMomentum(revenueData) {
    if (!revenueData || revenueData.length < 2) {
        return { change: '0%', trend: 'neutral' };
    }
    const last = revenueData[revenueData.length - 1]?.revenue || 0;
    const prev = revenueData[revenueData.length - 2]?.revenue || 0;
    return calcTrend(last, prev);
}

/**
 * Single dashboard payload — one DB round-trip batch for the admin home screen.
 */
async function getDashboardOverview() {
    const [
        kpis,
        revenueData,
        userGrowthData,
        recentActivity,
        topCities,
        subscriptionPieData,
        expiredSubscribers,
    ] = await Promise.all([
        getKpis(),
        getRevenueData(),
        getUserGrowthData(),
        getRecentActivity(),
        getTopCities(),
        getSubscriptionPieData(),
        getExpiredSubscribers(),
    ]);

    const revenueMomentum = getRevenueMomentum(revenueData);

    return {
        kpis,
        revenueData,
        userGrowthData,
        recentActivity,
        topCities,
        subscriptionPieData,
        expiredSubscribers,
        analytics: {
            revenueMomentum: revenueMomentum.change,
            revenueMomentumTrend: revenueMomentum.trend,
            generatedAt: new Date().toISOString(),
        },
    };
}

module.exports = {
    getDashboardOverview,
    getKpis,
    getRevenueData,
    getUserGrowthData,
    getRecentActivity,
    getTopCities,
    getSubscriptionPieData,
    getExpiredSubscribers,
    formatTimeAgo,
};
