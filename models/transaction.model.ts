const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    price: {
        type: Number,
        required: true
    },
    orderType: {
        type: String,
        enum: ["banner", "subscription"],
        default: null,
    },
    paymentStatus: {
        type: String,
        enum: ["pending", "success", "failed"],
        default: "pending"
    },
    paymentMethod: {
        type: String,
        required: true
    },
    transactionId: {
        type: String,
        required: true,
        unique: true
    },

    razorpayOrderId: String,

    razorpayPaymentId: String,

    razorpaySignature: String,

    paymentData: Object,
}, { timestamps: true });

TransactionSchema.index({ userId: 1, paymentStatus: 1 });
TransactionSchema.index({ userId: 1, paymentStatus: 1, "paymentData.couponCode": 1 });

module.exports = mongoose.model("Transaction", TransactionSchema);