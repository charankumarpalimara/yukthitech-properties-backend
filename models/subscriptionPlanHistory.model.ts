const mongoose = require("mongoose");
const SubscriptionPlansHistorySchema = new mongoose.Schema(
  {
    plan: {
      planType: {
        type: String,
        enum: ["topup", "regular"],
        required: [true, "Please add a plan type"],
      },
      name: {
        type: String,
        required: [true, "Please add a plan name"],
      },
      propertyLimit: {
        type: Number,
        required: [true, "Please add a property limit"],
      },
      durationType: {
        type: String,
        enum: ["monthly", "annual", "top-up"],
        default: null,
        // required: [true, 'Please add a duration'],
      },
      features: [
        {
          featureId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Feature",
            required: true,
          },
          name: {
            type: String,
            required: true,
          },
          isIncluded: {
            type: Boolean,
            default: true,
          },
        },
      ],
      price: {
        type: Number,
        required: [true, "Please add an amount"],
      },
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Please add a user ID"],
    },

    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      required: [true, "Please add a transaction ID"],
      unique: true,
      // default: null,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "success", "failed"],
      default: "pending",
    },

    startDate: {
      type: Date,
      required: [true, "Please add a start date"],
    },
    endDate: {
      type: Date,
      required: [true, "Please add an end date"],
    },
    status: {
      type: String,
      enum: ["active", "expired", "pending", "cancelled"],
      default: "active",
    },
  },
  { timestamps: true },
);

SubscriptionPlansHistorySchema.index({ userId: 1, transactionId: 1 });
SubscriptionPlansHistorySchema.index({ userId: 1, status: 1 });
SubscriptionPlansHistorySchema.index({
  status: 1,
  paymentStatus: 1,
  "plan.planType": 1,
  endDate: -1,
});
SubscriptionPlansHistorySchema.index({ paymentStatus: 1 });
SubscriptionPlansHistorySchema.index({ "plan.price": 1 });
SubscriptionPlansHistorySchema.index({ startDate: 1 });
SubscriptionPlansHistorySchema.index({ endDate: 1 });
SubscriptionPlansHistorySchema.index({ createdAt: -1 });

module.exports = mongoose.model(
  "SubscriptionPlansHistory",
  SubscriptionPlansHistorySchema,
);
