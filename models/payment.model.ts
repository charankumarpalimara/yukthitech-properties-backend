const mongoose = require("mongoose");

const paymentSchema =
  new mongoose.Schema(
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "users",
      },

      orderType: {
        type: String,
      },

      orderRef: {
        type: mongoose.Schema.Types.ObjectId,
      },

      email: {
        type: String,
        trim: true,
        lowercase: true,
      },

      mobile: {
        type: String,
        trim: true,
      },

      amount: Number,

      currency: {
        type: String,
        default: "INR",
      },

      razorpayOrderId: String,

      razorpayPaymentId: String,

      razorpaySignature: String,

      paymentMethod: String,

      paymentStatus: {
        type: String,
        enum: [
          "created",
          "pending",
          "paid",
          "failed",
          "refunded",
        ],
        default: "created",
      },

      paymentData: Object,

      notes: Object,
    },
    {
      timestamps: true,
    }
  );

module.exports = mongoose.model(
  "payments",
  paymentSchema
);