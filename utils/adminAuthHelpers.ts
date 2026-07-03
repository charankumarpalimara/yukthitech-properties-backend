const Admin = require('../models/admin.model');
import ErrorResponse from './errorResponse';
const { normalizeMobile, isValidMobile } = require('./mobile');

/**
 * Resolve admin account for OTP login by mobile number.
 */
async function findLoginAccountByMobile(mobile) {
    const normalized = normalizeMobile(mobile);
    if (!isValidMobile(normalized)) {
        return null;
    }

    const admin = await Admin.findOne({ mobile: normalized });
    if (admin) {
        return { kind: 'admin', account: admin, mobile: normalized };
    }

    return null;
}

/** @returns {boolean} true if account may proceed */
function assertLoginAccountActive(loginAccount, next) {
    const { account } = loginAccount;

    if (!account.isActive) {
        next(
            new ErrorResponse(
                'Admin account is inactive. Contact super admin.',
                403
            )
        );
        return false;
    }

    return true;
}

function formatAdminAuthResponse(admin) {
    return {
        _id: admin._id,
        id: admin._id,
        name: admin.name,
        email: admin.email,
        mobile: admin.mobile,
        avatar: admin.avatar || null,
        type: admin.type || 'admin',
        accountType: 'admin',
        permissions: null,
        isFullAccess: true,
        role: 'Administrator',
    };
}

module.exports = {
    findLoginAccountByMobile,
    normalizeMobile,
    isValidMobile,
    formatAdminAuthResponse,
    assertLoginAccountActive,
};
