import { getErrorMessage } from '../types/helpers';
const mongoose = require('mongoose');
const SubscriptionPlansHistory = require('../models/subscriptionPlanHistory.model');
const Property = require('../models/property.model');
const User = require('../models/user.model');
const Admin = require('../models/admin.model');
const notificationService = require('./notification.service');
const { sendEmail } = require('../config/mail');

/** Statuses that count toward subscription property limit (matches vendor dashboard). */
const COUNTABLE_STATUSES = ['verified', 'pending'];

const formatPropertyList = (properties) =>
    properties
        .map((p: Record<string, unknown>) => p.projectName || 'Untitled property')
        .join(', ');

/**
 * Sum propertyLimit from all present active subscriptions for a user.
 */
exports.getUserPropertyLimit = async (userId: string, now = new Date()) => {
    const [row] = await SubscriptionPlansHistory.aggregate([
        {
            $match: {
                userId: new mongoose.Types.ObjectId(userId),
                status: 'active',
                paymentStatus: 'success',
                startDate: { $lte: now },
                endDate: { $gte: now },
            },
        },
        {
            $group: {
                _id: '$userId',
                propertyLimit: { $sum: '$plan.propertyLimit' },
            },
        },
    ]);
    return row?.propertyLimit || 0;
};

/**
 * Deactivate newest listings over the user's subscription property limit.
 * @returns {Promise<{ userId, user, deactivated, propertyLimit, activeBefore }|null>}
 */
async function applyPropertyLimitForUser(userId, propertyLimit) {
    const limit = Number(propertyLimit) || 0;

    const activeListings = await Property.find({
        userId,
        status: { $in: COUNTABLE_STATUSES },
    })
        .sort({ createdAt: -1 })
        .select('_id projectName status createdAt')
        .lean();

    const excess = activeListings.length - limit;
    if (excess <= 0) {
        return null;
    }

    const toDeactivate = activeListings.slice(0, excess);
    const ids = toDeactivate.map((p: Record<string, unknown>) => p._id);

    await Property.updateMany({ _id: { $in: ids } }, { $set: { status: 'inactive' } });

    const user = await User.findById(userId)
        .select('name email mobile type')
        .lean();

    return {
        userId,
        user,
        deactivated: toDeactivate,
        propertyLimit: limit,
        activeBefore: activeListings.length,
    };
}

async function notifyUser(result) {
    const { user, deactivated, propertyLimit, activeBefore } = result;
    if (!user) return;

    const count = deactivated.length;
    const names = formatPropertyList(deactivated);
    const title = 'Properties set to inactive';
    const body = `${count} listing(s) were set to inactive because you exceeded your plan limit of ${propertyLimit} (you had ${activeBefore} active). Most recently posted: ${names}. Upgrade or remove listings to reactivate.`;

    const data = {
        event: 'property_limit_exceeded',
        propertyLimit: String(propertyLimit),
        deactivatedCount: String(count),
        propertyIds: deactivated.map((p: Record<string, unknown>) => String(p._id)).join(','),
    };

    try {
        const notifyResult = await notificationService.notifyUser(user._id, {
            title,
            body,
            type: 'subscription',
            data,
        });

        if (notifyResult?.skipped) {
            await notificationService.saveNotification({
                recipient: user._id,
                recipientModel: 'User',
                title,
                message: body,
                type: 'subscription',
                data,
            });
        }
    } catch (err: unknown) {
        console.error(`[PropertyLimit] User notification failed for ${user._id}:`, getErrorMessage(err));
    }

    if (user.email) {
        try {
            const emailBody = [
                `Hello ${user.name || 'Subscriber'},`,
                '',
                body,
                '',
                'Deactivated listings:',
                ...deactivated.map(
                    (p, i) => `${i + 1}. ${p.projectName || 'Untitled'} (${p._id})`
                ),
                '',
                'Thank you,',
                'Sherla Properties Team',
            ].join('\n');
            await sendEmail(user.email, title, emailBody);
        } catch (err: unknown) {
            console.error(`[PropertyLimit] User email failed for ${user._id}:`, getErrorMessage(err));
        }
    }
}

async function notifyAdmins(result) {
    const { user, deactivated, propertyLimit, activeBefore } = result;
    const userLabel = user
        ? `${user.name || 'User'} (${user.mobile || user.email || user._id})`
        : String(result.userId);

    const count = deactivated.length;
    const names = formatPropertyList(deactivated);
    const title = 'Property limit enforcement';
    const message = `${count} listing(s) auto-deactivated for ${userLabel}: exceeded limit ${propertyLimit} (had ${activeBefore} active). Properties: ${names}.`;

    const data = {
        event: 'property_limit_exceeded',
        userId: String(result.userId),
        propertyLimit: String(propertyLimit),
        deactivatedCount: String(count),
        propertyIds: deactivated.map((p: Record<string, unknown>) => String(p._id)).join(','),
    };

    try {
        await notificationService.sendNotificationToAdmins({
            title,
            message,
            type: 'subscription',
            data,
        });
    } catch (err: unknown) {
        console.error('[PropertyLimit] Admin notification failed:', getErrorMessage(err));
    }

    try {
        const admins = await Admin.find({ email: { $exists: true, $ne: null } }).select('email name').lean();
        const emailBody = [
            'Property limit enforcement report',
            '',
            message,
            '',
            'Deactivated property IDs:',
            deactivated.map((p: Record<string, unknown>) => `- ${p.projectName || 'Untitled'}: ${p._id}`).join('\n'),
        ].join('\n');

        await Promise.all(
            admins
                .filter((a) => a.email)
                .map((admin) =>
                    sendEmail(admin.email, title, emailBody).catch((err) => {
                        console.error(`[PropertyLimit] Admin email failed for ${admin.email}:`, getErrorMessage(err));
                    })
                )
        );
    } catch (err: unknown) {
        console.error('[PropertyLimit] Admin email batch failed:', getErrorMessage(err));
    }
}

/**
 * Enforce property limits for all users with an active subscription.
 * @returns {Promise<{ usersChecked: number, usersAdjusted: number, propertiesDeactivated: number }>}
 */
exports.enforcePropertyLimits = async () => {
    const now = new Date();

    const usersWithLimits = await SubscriptionPlansHistory.aggregate([
        {
            $match: {
                status: 'active',
                startDate: { $lte: now },
                endDate: { $gte: now },
            },
        },
        {
            $group: {
                _id: '$userId',
                propertyLimit: { $sum: '$plan.propertyLimit' },
            },
        },
    ]);

    let usersAdjusted = 0;
    let propertiesDeactivated = 0;

    for (const row of usersWithLimits) {
        const result = await exports.enforcePropertyLimitsForUser(row._id, row.propertyLimit);
        if (!result) continue;

        usersAdjusted += 1;
        propertiesDeactivated += result.deactivated.length;

        await notifyUser(result);
        await notifyAdmins(result);

        console.log(
            `[PropertyLimit] User ${row._id}: deactivated ${result.deactivated.length} properties (limit ${row.propertyLimit})`
        );
    }

    return {
        usersChecked: usersWithLimits.length,
        usersAdjusted,
        propertiesDeactivated,
    };
};

/**
 * Enforce limit for one user. Set notify: false when caller sends its own alerts (e.g. subscription expiry).
 */
exports.enforcePropertyLimitsForUser = async (userId: string, propertyLimit, options = {}) => {
    const result = await applyPropertyLimitForUser(userId, propertyLimit);
    if (!result) return null;

    if (options.notify !== false) {
        await notifyUser(result);
        await notifyAdmins(result);
    }

    return result;
};
