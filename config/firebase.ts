import { getErrorMessage } from '../types/helpers';
const admin = require("firebase-admin");
const serviceAccount = require("./sherlaproperties.json");

// Initialize Firebase Admin
try {
    if (admin.apps.length === 0) {
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
        });
        console.log("Firebase Admin SDK initialized successfully");
    }
} catch (error: unknown) {
    console.error("Firebase Admin initialization error:", getErrorMessage(error));
}

/**
 * Generate a custom Firebase token for a user
 * @param {string} userId - The user's ID
 * @returns {Promise<string|null>}
 */
const generateCustomToken = async (userId: string) => {
    if (!userId) return null;
    try {
        const token = await admin.auth().createCustomToken(userId.toString());
        return token;
    } catch (error: unknown) {
        console.error("Error generating custom Firebase token:", getErrorMessage(error));
        return null;
    }
};

module.exports = {
    admin,
    generateCustomToken
};
