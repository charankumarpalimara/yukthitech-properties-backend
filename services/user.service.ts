const mongoose = require('mongoose');
const User = require('../models/user.model');
const Property = require('../models/property.model');

const SELLER_TYPES = ['seller', 'owner', 'agent', 'builder'];
const ALL_USER_TYPES = ['buyer', ...SELLER_TYPES];
const BUYER_SCOPE = { type: 'buyer' };
const ALL_SELLERS_SCOPE = { type: { $ne: 'buyer' } };

const normalizeTypes = (type) => {
    if (!type) return [];
    return String(type)
        .split(',')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
};

const isBuyerSegment = (type) => {
    const types = normalizeTypes(type);
    return types.length === 1 && types[0] === 'buyer';
};

const getSegmentScope = (type) => {
    const types = normalizeTypes(type);

    if (!types.length || types.includes('all')) {
        return {};
    }

    const validTypes = types.filter((value) => ALL_USER_TYPES.includes(value));

    if (validTypes.length === 0) {
        return { ...ALL_SELLERS_SCOPE };
    }

    if (validTypes.length === 1) {
        return { type: validTypes[0] };
    }

    return { type: { $in: validTypes } };
};

const buildUserListQuery = ({ type, status, search } = {}) => {
    const query = { ...getSegmentScope(type) };

    if (status) query.status = status;

    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        query.$or = [
            { name: searchRegex },
            { email: searchRegex },
            { mobile: searchRegex },
            { city: searchRegex },
        ];
    }

    return query;
};

const fetchUserStats = async ({ type } = {}) => {
    const scope = getSegmentScope(type);
    const isBuyer = isBuyerSegment(type);

    if (isBuyer) {
        const [totalBuyers, activeBuyers, suspendedBuyers] = await Promise.all([
            User.countDocuments(scope),
            User.countDocuments({ ...scope, status: 'active' }),
            User.countDocuments({ ...scope, status: 'suspended' }),
        ]);

        return {
            segment: 'buyer',
            totalBuyers,
            activeBuyers,
            suspendedBuyers,
        };
    }

    const [totalSellers, activeSellers, suspendedSellers] = await Promise.all([
        User.countDocuments(scope),
        User.countDocuments({ ...scope, status: 'active' }),
        User.countDocuments({ ...scope, status: 'suspended' }),
    ]);

    return {
        segment: 'seller',
        totalSellers,
        activeSellers,
        suspendedSellers,
    };
};

exports.getAllUsers = async ({ page = 1, limit = 10, type, status, search }) => {
    const skip = (page - 1) * limit;
    const query = buildUserListQuery({ type, status, search });

    const [users, total, stats] = await Promise.all([
        User.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('-password')
            .lean(),
        User.countDocuments(query),
        fetchUserStats({ type }),
    ]);

    return {
        users,
        total,
        stats,
        pagination: {
            total,
            page,
            totalPages: Math.ceil(total / limit),
            limit,
        },
    };
};

exports.getUserById = async (id: string) => {
    const user = await User.findById(id).lean();
    if (!user) return null;

    const RECENT_LIMIT = 10;

    const [
        properties,
        subscriptionHistory,
        userLogs,
        [totalLogs]
    ] = await Promise.all([
        Property.find({ userId: user._id }).populate({ path: 'propertyType', select: 'name' }).sort({ createdAt: -1 }),
        mongoose.connection.db.collection('subscriptionplanshistories').find({ userId: user._id }).sort({ createdAt: -1 }).toArray(),
        mongoose.connection.db.collection('userlogs')
            .find({ userId: user._id })
            .sort({ createdAt: -1 })
            .limit(RECENT_LIMIT)
            .toArray(),
        Promise.all([
            mongoose.connection.db.collection('userlogs').countDocuments({ userId: user._id }),
        ])
    ]);

    user.properties = properties;
    user.subscriptionHistory = subscriptionHistory;
    user.userLogs = userLogs;
    user.transactions = [];
    user.counts = {
        totalLogs,
        totalTransactions: 0
    };

    return user;

};

exports.updateUserStatus = async (id, status) => {
    const user = await User.findById(id);
    if (!user) return null;
    user.status = status;
    await user.save();
    return user;
};

exports.exportUsers = ({ type, status, search }) => {
    const query = buildUserListQuery({ type, status, search });

    return User.find(query)
        .sort({ createdAt: -1 })
        .select('-password')
        .cursor();
};
