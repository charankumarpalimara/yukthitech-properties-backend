const Transaction = require('../models/transaction.model');

const getPeriodStartDate = (period) => {
    if (!period || period === 'all' || period === 'custom') return null;

    const now = new Date();

    if (period === 'monthly') {
        return new Date(now.getFullYear(), now.getMonth(), 1);
    }

    if (period === 'yearly') {
        return new Date(now.getFullYear(), 0, 1);
    }

    return null;
};

const parseDateBoundary = (dateStr, endOfDay = false) => {
    if (!dateStr) return null;

    const parts = String(dateStr).split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;

    const [year, month, day] = parts;
    const date = endOfDay
        ? new Date(year, month - 1, day, 23, 59, 59, 999)
        : new Date(year, month - 1, day, 0, 0, 0, 0);

    return Number.isNaN(date.getTime()) ? null : date;
};

const applyDateFilter = (query, { period, startDate, endDate }) => {
    const rangeStart = parseDateBoundary(startDate, false);
    const rangeEnd = parseDateBoundary(endDate, true);

    if (rangeStart || rangeEnd) {
        query.createdAt = {};
        if (rangeStart) query.createdAt.$gte = rangeStart;
        if (rangeEnd) query.createdAt.$lte = rangeEnd;
        return;
    }

    const periodStart = getPeriodStartDate(period);
    if (periodStart) {
        query.createdAt = { $gte: periodStart };
    }
};

const buildBaseQuery = ({ search, paymentStatus, period, startDate, endDate, userId }) => {
    const query: Record<string, unknown> = {};

    if (search) {
        query.transactionId = { $regex: search, $options: 'i' };
    }

    if (paymentStatus) {
        query.paymentStatus = paymentStatus;
    }

    if (userId) {
        query.userId = userId;
    }

    applyDateFilter(query, { period, startDate, endDate });

    return query;
};

exports.getTransactions = async ({
    userId,
    page = 1,
    limit = 10,
    search = '',
    paymentStatus,
    period = 'all',
    startDate,
    endDate,
}) => {
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 10;
    const skip = (pageNum - 1) * limitNum;
    const sortOptions = { createdAt: -1 };

    const query = buildBaseQuery({ search, paymentStatus, period, startDate, endDate, userId });

    const statsBaseQuery = buildBaseQuery({ search, period, startDate, endDate, userId });
    const successStatsQuery = { ...statsBaseQuery, paymentStatus: 'success' };
    const failedStatsQuery = { ...statsBaseQuery, paymentStatus: 'failed' };

    const listQuery = Transaction.find(query)
        .sort(sortOptions)
        .skip(skip)
        .limit(limitNum);

    if (!userId) {
        const [transactions, total, paymentSuccess, paymentFailed, totalRevenueResult] = await Promise.all([
            listQuery.clone().populate('userId', 'name email').lean(),
            Transaction.countDocuments(query),
            Transaction.countDocuments(successStatsQuery),
            Transaction.countDocuments(failedStatsQuery),
            Transaction.aggregate([
                { $match: successStatsQuery },
                { $group: { _id: null, total: { $sum: '$price' } } },
            ]),
        ]);

        const totalRevenue = totalRevenueResult.length > 0 ? totalRevenueResult[0].total : 0;

        return {
            transactions,
            stats: {
                paymentSuccess,
                paymentFailed,
                totalRevenue,
            },
            pagination: {
                page: pageNum,
                pages: Math.ceil(total / limitNum) || 1,
                limit: limitNum,
                total,
            },
        };
    }

    const [transactions, total, paymentSuccess, paymentFailed, totalRevenueResult] = await Promise.all([
        listQuery.lean(),
        Transaction.countDocuments(query),
        Transaction.countDocuments(successStatsQuery),
        Transaction.countDocuments(failedStatsQuery),
        Transaction.aggregate([
            { $match: successStatsQuery },
            { $group: { _id: null, total: { $sum: '$price' } } },
        ]),
    ]);

    const totalRevenue = totalRevenueResult.length > 0 ? totalRevenueResult[0].total : 0;

    return {
        transactions,
        stats: {
            paymentSuccess,
            paymentFailed,
            totalRevenue,
        },
        pagination: {
            page: pageNum,
            pages: Math.ceil(total / limitNum) || 1,
            limit: limitNum,
            total,
        },
    };
};
