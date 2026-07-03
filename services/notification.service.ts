import { getErrorMessage } from '../types/helpers';
const userFcmFunction = require('./fcmFunction.service');
const adminModel = require("../models/admin.model");
const User = require("../models/user.model");
const Notification = require("../models/notification.model");

const { isUnregisteredFcmError } = userFcmFunction;

async function clearUserFcmToken(userId) {
  try {
    await User.findByIdAndUpdate(userId, { fcmToken: null });
    console.warn(`Cleared stale FCM token for user ${userId}`);
  } catch (err: unknown) {
    console.warn(`Could not clear FCM token for user ${userId}:`, getErrorMessage(err));
  }
}

/**
 * Send push to a user by id; clears stale tokens on "device unregistered".
 */
exports.notifyUser = async (userId: string, { title, body, type, data = {} }) => {
  const user = await User.findById(userId).select("fcmToken");
  if (!user?.fcmToken) {
    return { success: false, skipped: true };
  }

  const result = await exports.sendNotification(user.fcmToken, {
    title,
    body,
    recipientId: user._id,
    recipientModel: "User",
    type,
    data,
  });

  if (result?.unregistered) {
    await clearUserFcmToken(userId);
  }

  return result;
};

/**
 * Send notification to a single token
 */
exports.sendNotification = async (token, { title, body, recipientId, recipientModel, type, data = {} }) => {
  const accessToken = await userFcmFunction.getAccessToken();

  const message = {
    message: {
      token: token,
      notification: {
        title: title,
        body: body,
      },
      android: {
        priority: "HIGH",
        notification: {
          sound: "default",
          channelId: "default",
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
            alert: {
              title: title,
              body: body,
            },
          },
        },
      },
      data: { ...data },
    },
  };

  try {
    const response = await userFcmFunction.sendMessage(accessToken, message);
    console.log("✅ Successfully sent notification:", response);

    // Save to database if recipient info is provided
    if (recipientId && recipientModel) {
      await Notification.create({
        recipient: recipientId,
        recipientModel,
        title,
        message: body,
        type: type || 'other',
        data
      });
      console.log(`💾 Saved notification record for ${recipientModel} ${recipientId}`);
    }

    return { success: true, response };
  } catch (err: unknown) {
    if (isUnregisteredFcmError(err)) {
      console.warn("FCM token unregistered; push notification skipped.");
      return { success: false, unregistered: true };
    }
    console.error("❌ Failed to send notification:", err.response?.data || getErrorMessage(err));
    throw err;
  }
};


exports.sendNotificationToAdmins = async (notificationData) => {
  try {
    const { title, message, usertype } = notificationData;

    if (!title || !message) {
      throw new Error("Title and message are required");
    }

    // Get all admin users
    const admins = await adminModel.find({});

    if (admins.length === 0) {
      console.log("⚠️ No admin users found in the database.");
      return { success: false, message: "No admin users found" };
    }

    console.log(`📣 Found ${admins.length} admin(s) in database. Creating database records...`);

    // Save to database for each admin so they have a history record
    try {
      const dbPromises = admins.map(admin => {
        return Notification.create({
          recipient: admin._id,
          recipientModel: 'Admin',
          title,
          message,
          type: notificationData.type || 'property_submission',
          data: notificationData.data || {}
        });
      });
      await Promise.all(dbPromises);
      console.log(`💾 Saved ${admins.length} notification records to database.`);
    } catch (dbErr) {
      console.error("❌ Failed to save notifications to database:", dbErr.message);
    }

    // Filter admins with FCM tokens for push notification
    const tokens = admins.map(admin => admin.fcmToken).filter(t => t);
    let results = [];

    if (tokens.length > 0) {
      console.log(`📱 Sending push notifications to ${tokens.length} admin device(s)...`);
      results = await exports.sendMultipleNotifications(title, message, tokens);
    } else {
      console.log("⚠️ No admins have FCM tokens registered.");
    }

    return {
      success: true,
      message: `Database records saved. Push notifications sent to ${results.filter(r => r.success).length}/${tokens.length} admin users`,
      results
    };
  } catch (error: unknown) {
    console.error("Error sending notifications to admins:", error);
    throw error;
  }
};

/**
 * Generic helper to save a notification without sending FCM (or for manual tracking)
 */
exports.saveNotification = async (data) => {
  try {
    const notification = await Notification.create(data);
    return notification;
  } catch (err: unknown) {
    console.error("Error saving notification:", err);
    return null;
  }
};


exports.sendMultipleNotifications = async (title, body, tokens, dataa = {}) => {
  if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
    console.log("No tokens provided for multiple notifications.");
    return [];
  }

  // Remove duplicates and empty tokens
  const validTokens = [...new Set(tokens.filter(t => t && typeof t === 'string'))];

  if (validTokens.length === 0) {
    console.log("No valid tokens found for multiple notifications.");
    return [];
  }

  const accessToken = await userFcmFunction.getAccessToken();

  const sendPromises = validTokens.map(async (token) => {
    const message = {
      message: {
        token: token,
        notification: {
          title: title,
          body: body,
        },
        android: {
          priority: "HIGH",
          notification: {
            sound: "default",
            channelId: "default",
          },
        },
        apns: {
          payload: {
            aps: {
              sound: "default",
              alert: {
                title: title,
                body: body,
              },
            },
          },
        },
        data: { ...dataa },
      },
    };

    try {
      const response = await userFcmFunction.sendMessage(accessToken, message);
      return { success: true, token, response };
    } catch (err: unknown) {
      console.error(`❌ Failed to send notification to token ${token.substring(0, 10)}...:`, err.response?.data || getErrorMessage(err));
      return { success: false, token, error: getErrorMessage(err) };
    }
  });

  const results = await Promise.all(sendPromises);
  const successCount = results.filter(r => r.success).length;
  console.log(`✅ Sent ${successCount}/${validTokens.length} notifications successfully.`);
  return results;
};
