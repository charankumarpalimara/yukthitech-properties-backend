import { getErrorMessage } from '../types/helpers';
const User = require('../models/user.model');
const Admin = require('../models/admin.model');
const Property = require('../models/property.model');
const SubscriptionPlansHistory = require('../models/subscriptionPlanHistory.model');
const notificationService = require('./notification.service');
const { sendEmail } = require('../config/mail');
const {
    enforcePropertyLimitsForUser,
    getUserPropertyLimit,
} = require('./propertyLimitEnforcement.service');

const formatDate = (date: Date | string) =>
    date
        ? new Date(date).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
          })
        : 'N/A';

/**
 * Notify user and admins when a subscription plan has expired.
 * @param {object} subscription - SubscriptionPlansHistory document (after status set to expired)
 * @param {{ propertiesInactivated?: number }} options
 */
exports.notifySubscriptionExpired = async (subscription, options = {}) => {
    const userId = subscription.userId;
    const planName = subscription.plan?.name || 'your plan';
    const expiredOn = formatDate(subscription.endDate);
    const inactivated = options.propertiesInactivated ?? 0;

    const user = await User.findById(userId).select('name email mobile').lean();
    if (!user) {
        console.warn(`[SubscriptionExpiry] User not found: ${userId}`);
        return;
    }

    const title = 'Subscription expired';
    const userMessage =
        inactivated > 0
            ? [
                  `Your "${planName}" subscription expired on ${expiredOn}.`,
                  `${inactivated} verified listing(s) were set to inactive.`,
                  'Renew your plan from the subscription page to restore access.',
              ].join(' ')
            : [
                  `Your previous plan "${planName}" ended on ${expiredOn}.`,
                  'Your current subscription remains active — no action needed.',
              ].join(' ');

    const data = {
        event: 'subscription_expired',
        plan: planName,
        expiredDate: String(subscription.endDate || ''),
        propertiesInactivated: String(inactivated),
    };

    try {
        const notifyResult = await notificationService.notifyUser(userId, {
            title,
            body: userMessage,
            type: 'subscription',
            data,
        });

        if (notifyResult?.skipped) {
            await notificationService.saveNotification({
                recipient: userId,
                recipientModel: 'User',
                title,
                message: userMessage,
                type: 'subscription',
                data,
            });
        }
    } catch (err: unknown) {
        console.error(`[SubscriptionExpiry] User notification failed for ${userId}:`, getErrorMessage(err));
    }

    if (user.email) {
        try {
            const emailBody = [
                `Hello ${user.name || 'Subscriber'},`,
                '',
                userMessage,
                '',
                `Plan: ${planName}`,
                `Expired on: ${expiredOn}`,
                inactivated > 0 ? `Listings set inactive: ${inactivated}` : '',
                '',
                'Please renew your subscription to continue using our services.',
                '',
                'Thank you,',
                'Sherla Properties Team',
            ]
                .filter(Boolean)
                .join('\n');

            await sendEmail(user.email, title, emailBody);
        } catch (err: unknown) {
            console.error(`[SubscriptionExpiry] User email failed for ${userId}:`, getErrorMessage(err));
        }
    }

    const userLabel = `${user.name || 'User'} (${user.mobile || user.email || userId})`;
    const adminTitle = 'Subscription expired';
    const adminMessage = `${userLabel}'s plan "${planName}" expired on ${expiredOn}.${
        inactivated > 0 ? ` ${inactivated} listing(s) set inactive.` : ''
    }`;

    try {
        await notificationService.sendNotificationToAdmins({
            title: adminTitle,
            message: adminMessage,
            type: 'subscription',
            data: {
                event: 'subscription_expired',
                userId: String(userId),
                plan: planName,
                expiredDate: String(subscription.endDate || ''),
            },
        });
    } catch (err: unknown) {
        console.error('[SubscriptionExpiry] Admin notification failed:', getErrorMessage(err));
    }

    try {
        const admins = await Admin.find({ email: { $exists: true, $ne: null } }).select('email').lean();
        const adminEmailBody = [
            'Subscription expiry alert',
            '',
            adminMessage,
            '',
            `User ID: ${userId}`,
            `Subscription ID: ${subscription._id}`,
        ].join('\n');

        await Promise.all(
            admins
                .filter((a) => a.email)
                .map((admin) =>
                    sendEmail(admin.email, adminTitle, adminEmailBody).catch((err) => {
                        console.error(`[SubscriptionExpiry] Admin email failed for ${admin.email}:`, getErrorMessage(err));
                    })
                )
        );
    } catch (err: unknown) {
        console.error('[SubscriptionExpiry] Admin email batch failed:', getErrorMessage(err));
    }
};

/**
 * Present active plan only: status active, started, and end date not passed.
 * Does not use expired or past plan rows.
 */
exports.userHasPresentActivePlan = async (userId: string, now = new Date()) => {
    const presentActive = await SubscriptionPlansHistory.findOne({
        userId,
        status: 'active',
        paymentStatus: 'success',
        startDate: { $lte: now },
        endDate: { $gte: now },
    });
    return Boolean(presentActive);
};

/** @deprecated Use userHasPresentActivePlan */
exports.userHasActiveSubscription = exports.userHasPresentActivePlan;

/**
 * Mark plans where status is active but endDate < now as expired.
 * Inactivate listings only when user has no present active plan left.
 */
exports.processExpiredSubscriptions = async () => {
    const now = new Date();
    const expiredSubs = await SubscriptionPlansHistory.find({
        status: 'active',
        endDate: { $lt: now },
    });

    let propertiesInactivatedTotal = 0;

    for (const sub of expiredSubs) {
        sub.status = 'expired';
        await sub.save();

        const hasPresentActivePlan = await exports.userHasPresentActivePlan(sub.userId, now);
        const propertyLimit = hasPresentActivePlan
            ? await getUserPropertyLimit(sub.userId, now)
            : 0;

        const limitResult = await enforcePropertyLimitsForUser(sub.userId, propertyLimit, {
            notify: false,
        });
        const propertiesInactivated = limitResult?.deactivated?.length || 0;
        propertiesInactivatedTotal += propertiesInactivated;

        await exports.notifySubscriptionExpired(sub, {
            propertiesInactivated,
            propertyLimit,
        });
    }

    return {
        expiredCount: expiredSubs.length,
        propertiesInactivated: propertiesInactivatedTotal,
    };
};

/**
 * Delete all properties for users with no active plan 30+ days after expiry.
 */
exports.deletePropertiesAfterLongExpiry = async () => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const oldExpiredSubs = await SubscriptionPlansHistory.find({
        status: 'expired',
        endDate: { $lt: thirtyDaysAgo },
    });

    let deletedTotal = 0;

    const now = new Date();

    for (const sub of oldExpiredSubs) {
        const hasPresentActivePlan = await exports.userHasPresentActivePlan(sub.userId, now);

        if (!hasPresentActivePlan) {
            const result = await Property.deleteMany({ userId: sub.userId });
            deletedTotal += result.deletedCount;
        }
    }

    return {
        oldExpiredSubsChecked: oldExpiredSubs.length,
        propertiesDeleted: deletedTotal,
    };
};
