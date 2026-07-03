const mongoose = require("mongoose");

const otpSchema = new mongoose.Schema(
    {
        mobile: {
            type: String,
            required: true,
            index: true, // fast lookup
        },
        otpHash: {
            type: String,
            required: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
        attempts: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true }
);

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Otp", otpSchema);