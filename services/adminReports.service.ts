const User = require('../models/user.model');
const Property = require('../models/property.model');
const SubscriptionPlanHistory = require('../models/subscriptionPlanHistory.model');
const Transaction = require('../models/transaction.model');

const PLAN_COLORS = ['#94A3B8', '#F59E0B', '#2E353A', '#3b82f6', '#10b981', '#8b5cf6', '#f43f5e'];
const PROPERTY_COLORS = ['#F59E0B', '#2E353A', '#64748B', '#FCD34D', '#3b82f6', '#10b981', '#f43f5e'];

const RANGE_MONTHS = {
    '3months': 3,
    '6months': 6,
    '1year': 12,
};

function startOfMonth(date: Date | string) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
}

function endOfMonth(date: Date | string) {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function addMonths(date, n) {
    return new Date(date.getFullYear(), date.getMonth() + n, 1);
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

function getRangeConfig(range) {
    const months = RANGE_MONTHS[range] || 6;
    const now = new Date();
    const rangeStart = addMonths(startOfMonth(now), -(months - 1));
    const prevRangeStart = addMonths(rangeStart, -months);
    return { months, rangeStart, prevRangeStart, prevRangeEnd: rangeStart, range };
}

function monthKey(date: Date | string) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function buildMonthLabels(months) {
    const now = new Date();
    const labels = [];
    for (let i = months - 1; i >= 0; i--) {
        const d = addMonths(startOfMonth(now), -i);
        labels.push({
            key: monthKey(d),
            month: d.toLocaleString('default', { month: 'short', year: '2-digit' }),
        });
    }
    return labels;
}

async function countInRange(model, query, rangeStart, rangeEnd) {
    const dateQuery = { createdAt: { $gte: rangeStart } };
    if (rangeEnd) dateQuery.createdAt.$lt = rangeEnd;
    return model.countDocuments({ ...query, ...dateQuery });
}

async function sumRevenueInRange(rangeStart, rangeEnd) {
    const match = { paymentStatus: 'success', createdAt: { $gte: rangeStart } };
    if (rangeEnd) match.createdAt.$lt = rangeEnd;

    const result = await Transaction.aggregate([
        { $match: match },
        { $group: { _id: null, total: { $sum: '$price' } } },
    ]);
    return result[0]?.total || 0;
}

async function getSummary(rangeStart, prevRangeStart, prevRangeEnd) {
    const [
        revenueCurrent,
        revenuePrevious,
        buyersCurrent,
        buyersPrevious,
        propertiesCurrent,
        propertiesPrevious,
        subscriptionsCurrent,
        subscriptionsPrevious,
    ] = await Promise.all([
        sumRevenueInRange(rangeStart),
        sumRevenueInRange(prevRangeStart, prevRangeEnd),
        countInRange(User, { type: 'buyer' }, rangeStart),
        countInRange(User, { type: 'buyer' }, prevRangeStart, prevRangeEnd),
        countInRange(Property, {}, rangeStart),
        countInRange(Property, {}, prevRangeStart, prevRangeEnd),
        countInRange(SubscriptionPlanHistory, { paymentStatus: 'success' }, rangeStart),
        countInRange(SubscriptionPlanHistory, { paymentStatus: 'success' }, prevRangeStart, prevRangeEnd),
    ]);

    const revenueTrend = calcTrend(revenueCurrent, revenuePrevious);
    const buyersTrend = calcTrend(buyersCurrent, buyersPrevious);
    const propertiesTrend = calcTrend(propertiesCurrent, propertiesPrevious);
    const subscriptionsTrend = calcTrend(subscriptionsCurrent, subscriptionsPrevious);

    return {
        totalRevenue: {
            value: revenueCurrent,
            display: `₹${revenueCurrent.toLocaleString('en-IN')}`,
            change: revenueTrend.change,
            trend: revenueTrend.trend,
        },
        newBuyers: {
            value: buyersCurrent,
            display: buyersCurrent.toLocaleString('en-IN'),
            change: buyersTrend.change,
            trend: buyersTrend.trend,
        },
        propertiesListed: {
            value: propertiesCurrent,
            display: propertiesCurrent.toLocaleString('en-IN'),
            change: propertiesTrend.change,
            trend: propertiesTrend.trend,
        },
        newSubscriptions: {
            value: subscriptionsCurrent,
            display: subscriptionsCurrent.toLocaleString('en-IN'),
            change: subscriptionsTrend.change,
            trend: subscriptionsTrend.trend,
        },
    };
}

async function getRevenueCharts(rangeStart, months) {
    const monthlyRows = await SubscriptionPlanHistory.aggregate([
        {
            $match: {
                paymentStatus: 'success',
                createdAt: { $gte: rangeStart },
            },
        },
        {
            $group: {
                _id: {
                    year: { $year: '$createdAt' },
                    month: { $month: '$createdAt' },
                    plan: { $ifNull: ['$plan.name', 'Unknown'] },
                },
                revenue: { $sum: '$plan.price' },
            },
        },
    ]);

    const planTotals = {};
    const monthPlanMap = new Map();

    monthlyRows.forEach((row) => {
        const plan = row._id.plan || 'Unknown';
        const key = `${row._id.year}-${String(row._id.month).padStart(2, '0')}`;
        planTotals[plan] = (planTotals[plan] || 0) + row.revenue;

        if (!monthPlanMap.has(key)) monthPlanMap.set(key, {});
        monthPlanMap.get(key)[plan] = (monthPlanMap.get(key)[plan] || 0) + row.revenue;
    });

    const sortedPlans = Object.entries(planTotals)
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name);

    const topPlans = sortedPlans.slice(0, 5);
    const hasOther = sortedPlans.length > 5;

    const planMeta = topPlans.map((name, i) => ({
        key: name.replace(/\s+/g, '_'),
        name,
        color: PLAN_COLORS[i % PLAN_COLORS.length],
    }));

    if (hasOther) {
        planMeta.push({ key: 'Other', name: 'Other', color: '#cbd5e1' });
    }

    const monthLabels = buildMonthLabels(months);
    const revenueByMonth = monthLabels.map(({ key, month }) => {
        const row = { month };
        const plans = monthPlanMap.get(key) || {};
        let otherTotal = 0;

        sortedPlans.forEach((planName) => {
            const amount = plans[planName] || 0;
            if (topPlans.includes(planName)) {
                const meta = planMeta.find((p: Record<string, unknown>) => p.name === planName);
                row[meta.key] = amount;
            } else {
                otherTotal += amount;
            }
        });

        if (hasOther) row.Other = otherTotal;
        return row;
    });

    const revenueByPlan = sortedPlans.map((name, i) => ({
        name,
        value: planTotals[name] || 0,
        color: PLAN_COLORS[i % PLAN_COLORS.length],
    }));

    const lastMonth = revenueByMonth[revenueByMonth.length - 1];
    const prevMonth = revenueByMonth[revenueByMonth.length - 2];
    const sumMonth = (m) =>
        planMeta.reduce((acc, p) => acc + (m?.[p.key] || 0), 0);
    const momentum = calcTrend(sumMonth(lastMonth), sumMonth(prevMonth));

    return {
        revenueByMonth,
        revenueByPlan: revenueByPlan.filter((p: Record<string, unknown>) => p.value > 0),
        planKeys: planMeta,
        revenueMomentum: momentum,
    };
}

async function getUserGrowth(rangeStart, months) {
    const monthlyNew = await User.aggregate([
        { $match: { createdAt: { $gte: rangeStart } } },
        {
            $group: {
                _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
                newUsers: { $sum: 1 },
            },
        },
    ]);

    const newMap = new Map(
        monthlyNew.map((r) => [
            `${r._id.year}-${String(r._id.month).padStart(2, '0')}`,
            r.newUsers,
        ])
    );

    const monthLabels = buildMonthLabels(months);
    const userGrowth = [];

    for (const { key, month } of monthLabels) {
        const [y, m] = key.split('-').map(Number);
        const end = endOfMonth(new Date(y, m - 1, 1));
        const totalUsers = await User.countDocuments({ createdAt: { $lte: end } });
        const newUsers = newMap.get(key) || 0;
        userGrowth.push({
            month,
            users: totalUsers,
            newUsers,
            totalUsers,
        });
    }

    return userGrowth;
}

async function getPropertyByType(rangeStart) {
    const rows = await Property.aggregate([
        { $match: { createdAt: { $gte: rangeStart } } },
        {
            $lookup: {
                from: 'categories',
                localField: 'propertyType',
                foreignField: '_id',
                as: 'category',
            },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
            $group: {
                _id: { $ifNull: ['$category.name', 'Uncategorized'] },
                count: { $sum: 1 },
            },
        },
        { $sort: { count: -1 } },
    ]);

    return rows.map((r, i) => ({
        name: r._id,
        value: r.count,
        color: PROPERTY_COLORS[i % PROPERTY_COLORS.length],
    }));
}

async function getReportsOverview(range = '6months') {
    const { months, rangeStart, prevRangeStart, prevRangeEnd, range: rangeKey } =
        getRangeConfig(range);

    const [summary, revenueCharts, userGrowth, propertyByType] = await Promise.all([
        getSummary(rangeStart, prevRangeStart, prevRangeEnd),
        getRevenueCharts(rangeStart, months),
        getUserGrowth(rangeStart, months),
        getPropertyByType(rangeStart),
    ]);

    return {
        summary,
        revenueByMonth: revenueCharts.revenueByMonth,
        revenueByPlan: revenueCharts.revenueByPlan,
        planKeys: revenueCharts.planKeys,
        revenueMomentum: revenueCharts.revenueMomentum,
        userGrowth,
        propertyByType,
        range: rangeKey,
        generatedAt: new Date().toISOString(),
    };
}

function buildExportCsv(data) {
    const lines = [];
    lines.push('Sherla Properties — Analytics Report');
    lines.push(`Range,${data.range}`);
    lines.push(`Generated,${data.generatedAt}`);
    lines.push('');
    lines.push('Summary Metric,Value,Trend');
    lines.push(`Total Revenue,${data.summary.totalRevenue.value},${data.summary.totalRevenue.change}`);
    lines.push(`New Buyers,${data.summary.newBuyers.value},${data.summary.newBuyers.change}`);
    lines.push(`Properties Listed,${data.summary.propertiesListed.value},${data.summary.propertiesListed.change}`);
    lines.push(`New Subscriptions,${data.summary.newSubscriptions.value},${data.summary.newSubscriptions.change}`);
    lines.push('');
    lines.push('Monthly Revenue by Plan');
    const planHeaders = ['Month', ...(data.planKeys || []).map((p: Record<string, unknown>) => p.name)];
    lines.push(planHeaders.join(','));
    (data.revenueByMonth || []).forEach((row) => {
        const cols = [row.month, ...(data.planKeys || []).map((p: Record<string, unknown>) => row[p.key] || 0)];
        lines.push(cols.join(','));
    });
    lines.push('');
    lines.push('Plan,Revenue');
    (data.revenueByPlan || []).forEach((p: Record<string, unknown>) => lines.push(`${p.name},${p.value}`));
    lines.push('');
    lines.push('Month,Total Users,New Users');
    (data.userGrowth || []).forEach((r) => lines.push(`${r.month},${r.totalUsers},${r.newUsers}`));
    lines.push('');
    lines.push('Property Type,Count');
    (data.propertyByType || []).forEach((p: Record<string, unknown>) => lines.push(`${p.name},${p.value}`));
    return lines.join('\n');
}

module.exports = {
    getReportsOverview,
    buildExportCsv,
    getRangeConfig,
};
