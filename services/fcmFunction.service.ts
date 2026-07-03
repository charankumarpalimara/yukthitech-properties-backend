import { getErrorMessage } from '../types/helpers';

const { GoogleAuth } = require('google-auth-library');
const axios = require('axios');
const path = require('path');
const serviceAccount = require("../config/sherlaproperties.json");

// Your Firebase project ID extracted from service account
const projectId = serviceAccount.project_id;

// Scopes required for FCM
const SCOPES = ['https://www.googleapis.com/auth/firebase.messaging'];


// Function to get access token using service account credentials
exports.getAccessToken = async () => {
    try {
        const auth = new GoogleAuth({
            credentials: serviceAccount,
            scopes: SCOPES
        });
        const client = await auth.getClient();
        const accessToken = await client.getAccessToken();
        return accessToken.token;
    } catch (error: unknown) {
        throw new Error(`Failed to get access token: ${getErrorMessage(error)}`);
    }
}

function isUnregisteredFcmError(error) {
    const errData = error?.response?.data?.error;
    if (!errData) return false;
    const message = String(errData.message || '').toLowerCase();
    return (
        errData.code === 404 ||
        errData.status === 'NOT_FOUND' ||
        message.includes('unregistered') ||
        message.includes('not registered')
    );
}

exports.isUnregisteredFcmError = isUnregisteredFcmError;

// Function to send the message
exports.sendMessage = async (accessToken, message) => {
    try {
        const FCM_URL = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
        };

        const response = await axios.post(FCM_URL, message, { headers });
        return response.data;
    } catch (error: unknown) {
        if (!isUnregisteredFcmError(error)) {
            console.error('Error sending message:', error.response ? error.response.data : getErrorMessage(error));
        }
        throw error;
    }
};
