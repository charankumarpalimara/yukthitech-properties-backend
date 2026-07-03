const mongoose = require('mongoose');

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Coupon code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed'],
      default: 'percentage',
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      min: [0, 'Discount value cannot be negative'],
    },
    maxDiscountAmount: {
      type: Number,
      min: 0,
      default: null,
    },
    minOrderAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    applicableTo: {
      type: String,
      enum: ['all', 'subscription'],
      default: 'all',
    },
    couponFor: {
      type: String,
      enum: ['all_users', 'single_user'],
      default: 'all_users',
    },
    assignedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    usageLimit: {
      type: Number,
      min: 0,
      default: null,
    },
    usedCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    perUserLimit: {
      type: Number,
      min: 1,
      default: 1,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
    },
  },
  { timestamps: true }
);

couponSchema.index({ isActive: 1, endDate: 1 });
couponSchema.index({ isActive: 1, applicableTo: 1, startDate: 1, endDate: 1 });
couponSchema.index({ couponFor: 1, assignedUserId: 1 });

couponSchema.pre('save', function () {
  if (this.code) {
    this.code = String(this.code).trim().toUpperCase();
  }
});

module.exports = mongoose.model('Coupon', couponSchema);
