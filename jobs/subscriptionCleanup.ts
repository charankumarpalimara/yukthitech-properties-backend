const { Queue, Worker } = require('bullmq');
const Redis = require('ioredis');
const { enforcePropertyLimits } = require('../services/propertyLimitEnforcement.service');
const {
    processExpiredSubscriptions,
    deletePropertiesAfterLongExpiry,
} = require('../services/subscriptionExpiry.service');

// Redis connection
const connection = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    maxRetriesPerRequest: null // BullMQ requires this
});

// Create Queue
const subscriptionQueue = new Queue('subscriptionQueue', { connection });

// Worker
const worker = new Worker('subscriptionQueue', async job => {
    console.log(`[BullMQ] Processing job: ${job.name}`);

    if (job.name === 'checkExpirations') {
        const expiryResult = await processExpiredSubscriptions();
        console.log(
            `[BullMQ] Processed ${expiryResult.expiredCount} expired subscription(s); ` +
            `${expiryResult.propertiesInactivated} properties inactivated.`
        );

        const deleteResult = await deletePropertiesAfterLongExpiry();
        console.log(
            `[BullMQ] Long-expiry cleanup: checked ${deleteResult.oldExpiredSubsChecked}, ` +
            `deleted ${deleteResult.propertiesDeleted} properties.`
        );

        // Deactivate newest listings when user exceeds active plan property limit
        const limitResult = await enforcePropertyLimits();
        console.log(
            `[BullMQ] Property limit enforcement: checked ${limitResult.usersChecked} users, ` +
            `adjusted ${limitResult.usersAdjusted}, deactivated ${limitResult.propertiesDeactivated} properties.`
        );
    }
}, { connection });

// Setup repeatable job
const setupSubscriptionJob = async () => {
    try {
        // Clear old repeatable jobs to avoid duplicates
        const repeatableJobs = await subscriptionQueue.getRepeatableJobs();
        for (const job of repeatableJobs) {
            await subscriptionQueue.removeRepeatableByKey(job.key);
        }

        await subscriptionQueue.add('checkExpirations', {}, {
            repeat: {
                pattern: '0 0 * * *', // Every day at midnight
            },
        });
        console.log('[BullMQ] Subscription check job scheduled daily at midnight (includes property limit enforcement)');
    } catch (error: unknown) {
        console.error('[BullMQ] Error setting up job:', error);
    }
};

module.exports = {
    setupSubscriptionJob,
    subscriptionQueue

};
