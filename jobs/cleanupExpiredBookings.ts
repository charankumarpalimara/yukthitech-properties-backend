const cron = require('node-cron');
const { enforcePropertyLimits } = require('../services/propertyLimitEnforcement.service');
const {
  processExpiredSubscriptions,
  deletePropertiesAfterLongExpiry,
} = require('../services/subscriptionExpiry.service');

// Run cleanup jobs every hour
cron.schedule('0 * * * *', async () => {
  try {
    console.log('Running subscription expiry job...');
    const expiryResult = await processExpiredSubscriptions();
    if (expiryResult.expiredCount > 0) {
      console.log(
        `Subscription expiry: processed ${expiryResult.expiredCount} plan(s), ` +
        `${expiryResult.propertiesInactivated} properties inactivated (notifications sent).`
      );
    }

    const deleteResult = await deletePropertiesAfterLongExpiry();
    if (deleteResult.propertiesDeleted > 0) {
      console.log(
        `Long-expiry cleanup: deleted ${deleteResult.propertiesDeleted} properties.`
      );
    }
  } catch (error: unknown) {
    console.error('Error in subscription expiry job:', error);
  }

  try {
    console.log('Running property limit enforcement job...');
    const limitResult = await enforcePropertyLimits();
    if (limitResult.propertiesDeactivated > 0) {
      console.log(
        `Property limit enforcement: deactivated ${limitResult.propertiesDeactivated} properties ` +
        `for ${limitResult.usersAdjusted} user(s)`
      );
    }
  } catch (error: unknown) {
    console.error('Error in property limit enforcement job:', error);
  }
});

console.log(
  'Hourly jobs scheduled: subscription expiry (+ email/notify), property limits'
);
