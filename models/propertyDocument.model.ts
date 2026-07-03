const mongoose = require('mongoose');

const PropertyDocumentSchema = new mongoose.Schema({
    propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property',
        required: true
    },

    // Legal Advisor Details (Verified)
    legalAdvisor: {
        fullName: { type: String, trim: true },
        rollNumber: { type: String, trim: true },
        memberOf: { type: String, trim: true }, // Bar Council
        contactNumber: { type: String, trim: true },
        idCardFront: { type: String },
        idCardBack: { type: String }
    },

    // Technical Permits
    layoutPermission: {
        number: { type: String, trim: true },
        doc: { type: String } // URL
    },
    buildingPermission: {
        number: { type: String, trim: true },
        doc: { type: String } // URL
    },
    hmdaApproval: {
        number: { type: String, trim: true },
        doc: { type: String } // URL
    },

    // RERA Compliance
    rera: {
        number: { type: String, trim: true },
        certificate: [{ type: String }], // URL
        expiry: { type: Date }
    },

    // Dynamic Approvals
    additionalApprovals: [{
        title: { type: String, trim: true },
        number: { type: String, trim: true },
        doc: { type: String } // URL
    }],

    // Internal Notes/Verification Status
    verificationStatus: {
        type: String,
        enum: ['pending', 'verified', 'rejected'],
        default: 'pending'
    },
    verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    verifiedAt: { type: Date }

}, {
    timestamps: true
});

PropertyDocumentSchema.index({ propertyId: 1 });

module.exports = mongoose.model('PropertyDocument', PropertyDocumentSchema);

