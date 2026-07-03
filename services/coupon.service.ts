import { getErrorMessage } from '../types/helpers';
const Coupon = require('../models/coupon.model');
const User = require('../models/user.model');
const { sendEmail } = require('../config/mail');

const normalizeCode = (code) => String(code || '').trim().toUpperCase();

const buildListQuery = ({ search = '', status = '' }) => {
  const query: Record<string, unknown> = {};
  const now = new Date();

  if (search) {
    const regex = { $regex: search, $options: 'i' };
    query.$or = [{ code: regex }, { description: regex }];
  }

  if (status === 'active') {
    query.isActive = true;
    query.$and = [
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
    ];
  } else if (status === 'inactive') {
    query.isActive = false;
  } else if (status === 'expired') {
    query.endDate = { $lt: now };
  } else if (status === 'scheduled') {
    query.startDate = { $gt: now };
  }

  return query;
};

exports.createCoupon = async (data, createdBy) => {
  const payload = {
    ...data,
    code: normalizeCode(data.code),
    createdBy: createdBy || null,
  };
  return Coupon.create(payload);
};

exports.getCoupons = async ({ page = 1, limit = 10, search = '', status = '' }) => {
  const skip = (page - 1) * limit;
  const query = buildListQuery({ search, status });
  const now = new Date();

  const [total, coupons, totalAll, activeCount, expiredCount, inactiveCount] = await Promise.all([
    Coupon.countDocuments(query),
    Coupon.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('assignedUserId', 'name email mobile type')
      .lean(),
    Coupon.countDocuments(),
    Coupon.countDocuments({
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ],
    }),
    Coupon.countDocuments({ endDate: { $lt: now } }),
    Coupon.countDocuments({ isActive: false }),
  ]);

  return {
    coupons,
    counts: {
      total: totalAll,
      active: activeCount,
      expired: expiredCount,
      inactive: inactiveCount,
    },
    pagination: {
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      limit,
    },
  };
};

exports.getCouponById = async (id: string) =>
  Coupon.findById(id).populate('assignedUserId', 'name email mobile type').lean();

exports.updateCoupon = async (id, updateData) => {
  const payload = { ...updateData };
  if (payload.code) payload.code = normalizeCode(payload.code);
  return Coupon.findByIdAndUpdate(id, payload, { new: true, runValidators: true }).lean();
};

exports.deleteCoupon = async (id: string) => Coupon.findByIdAndDelete(id);

const calculateDiscount = (coupon, orderAmount) => {
  const amount = Number(orderAmount) || 0;
  if (amount <= 0) {
    return { discountAmount: 0, finalAmount: 0 };
  }

  let discountAmount = 0;
  if (coupon.discountType === 'percentage') {
    discountAmount = (amount * coupon.discountValue) / 100;
    if (coupon.maxDiscountAmount != null && coupon.maxDiscountAmount > 0) {
      discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
    }
  } else {
    discountAmount = coupon.discountValue;
  }

  discountAmount = Math.min(Math.max(discountAmount, 0), amount);
  const finalAmount = Math.max(amount - discountAmount, 0);

  return {
    discountAmount: Math.round(discountAmount * 100) / 100,
    finalAmount: Math.round(finalAmount * 100) / 100,
  };
};

exports.validateCouponForOrder = async ({
  code,
  userId,
  orderAmount,
  applicableTo = 'subscription',
}) => {
  const normalizedCode = normalizeCode(code);
  if (!normalizedCode) {
    throw new Error('Coupon code is required');
  }

  const coupon = await Coupon.findOne({ code: normalizedCode });
  if (!coupon) {
    throw new Error('Invalid coupon code');
  }

  const now = new Date();
  if (!coupon.isActive) {
    throw new Error('This coupon is not active');
  }
  if (coupon.startDate && new Date(coupon.startDate) > now) {
    throw new Error('This coupon is not valid yet');
  }
  if (coupon.endDate && new Date(coupon.endDate) < now) {
    throw new Error('This coupon has expired');
  }
  if (coupon.applicableTo !== 'all' && coupon.applicableTo !== applicableTo) {
    throw new Error('This coupon cannot be used for subscriptions');
  }
  if (coupon.couponFor === 'single_user') {
    const assignedId = String(coupon.assignedUserId || '');
    if (!assignedId || assignedId !== String(userId)) {
      throw new Error('This coupon is not assigned to your account');
    }
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw new Error('This coupon has reached its usage limit');
  }

  const amount = Number(orderAmount) || 0;
  if (amount < (coupon.minOrderAmount || 0)) {
    throw new Error(
      `Minimum order amount is ₹${Number(coupon.minOrderAmount || 0).toLocaleString('en-IN')}`
    );
  }

  const Transaction = require('../models/transaction.model');
  const userUsageCount = await Transaction.countDocuments({
    userId,
    paymentStatus: 'success',
    'paymentData.couponCode': normalizedCode,
  });
  if (userUsageCount >= (coupon.perUserLimit || 1)) {
    throw new Error('You have already used this coupon');
  }

  const { discountAmount, finalAmount } = calculateDiscount(coupon, amount);

  return {
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount,
    originalAmount: amount,
    finalAmount,
    description: coupon.description || '',
  };
};

exports.incrementCouponUsage = async (code) => {
  const normalizedCode = normalizeCode(code);
  if (!normalizedCode) return null;
  return Coupon.findOneAndUpdate(
    { code: normalizedCode },
    { $inc: { usedCount: 1 } },
    { new: true }
  );
};

const formatCouponSummary = (coupon) => ({
  _id: coupon._id,
  code: coupon.code,
  description: coupon.description || '',
  discountType: coupon.discountType,
  discountValue: coupon.discountValue,
  maxDiscountAmount: coupon.maxDiscountAmount,
  minOrderAmount: coupon.minOrderAmount || 0,
  couponFor: coupon.couponFor,
  endDate: coupon.endDate,
});

const getDiscountLabel = (coupon) => {
  if (coupon.discountType === 'percentage') {
    const cap =
      coupon.maxDiscountAmount != null && coupon.maxDiscountAmount > 0
        ? ` (max ₹${Number(coupon.maxDiscountAmount).toLocaleString('en-IN')})`
        : '';
    return `${coupon.discountValue}% off${cap}`;
  }
  return `₹${Number(coupon.discountValue || 0).toLocaleString('en-IN')} off`;
};

const APPLICABLE_LABELS = {
  all: 'All plans',
  subscription: 'Subscription plans',
};

const formatDateForEmail = (date: Date | string) => {
  if (!date) return 'Not set';
  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

exports.notifyAssignedUserAboutCoupon = async (coupon) => {
  if (!coupon || coupon.couponFor !== 'single_user' || !coupon.assignedUserId) return;

  const userId = coupon.assignedUserId._id || coupon.assignedUserId;
  const user =
    coupon.assignedUserId?.email != null
      ? coupon.assignedUserId
      : await User.findById(userId).select('name email').lean();

  if (!user?.email) return;

  const websiteUrl = (
    process.env.WEBSITE_URL || process.env.CLIENT_URL || 'https://sherlaproperties.com'
  ).replace(/\/$/, '');
  const applicableLabel = APPLICABLE_LABELS[coupon.applicableTo] || coupon.applicableTo;
  const subject = 'You received a special coupon — Sherla Properties';

  const lines = [
    `Hello ${user.name || 'there'},`,
    '',
    'A coupon has been created specially for you on Sherla Properties.',
    '',
    `Coupon code: ${coupon.code}`,
    `Discount: ${getDiscountLabel(coupon)}`,
    `Valid for: ${applicableLabel}`,
  ];

  if (coupon.description) {
    lines.push(`Note: ${coupon.description}`);
  }
  if ((coupon.minOrderAmount || 0) > 0) {
    lines.push(`Minimum order: ₹${Number(coupon.minOrderAmount).toLocaleString('en-IN')}`);
  }
  lines.push(`Start date: ${formatDateForEmail(coupon.startDate)}`);
  lines.push(`End date: ${coupon.endDate ? formatDateForEmail(coupon.endDate) : 'No expiry'}`);
  if (!coupon.isActive) {
    lines.push('Status: This coupon is currently inactive.');
  }
  lines.push('');
  lines.push('Apply this code during checkout to get your discount.');
  lines.push('');
  lines.push(`Visit: ${websiteUrl}/subscription`);
  lines.push('');
  lines.push('Thank you,');
  lines.push('Sherla Properties Team');

  try {
    await sendEmail(user.email, subject, lines.join('\n'));
  } catch (err: unknown) {
    console.error('Single-user coupon email failed:', getErrorMessage(err));
  }
};

exports.getAvailableCouponsForUser = async ({
  userId,
  applicableTo = 'subscription',
  orderAmount = null,
}) => {
  const now = new Date();
  const amount = orderAmount != null ? Number(orderAmount) : null;
  const Transaction = require('../models/transaction.model');

  const coupons = await Coupon.find({
    isActive: true,
    applicableTo: { $in: ['all', applicableTo] },
    $and: [
      { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
      { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      {
        $or: [
          { couponFor: 'all_users' },
          { couponFor: 'single_user', assignedUserId: userId },
        ],
      },
    ],
  })
    .sort({ couponFor: 1, createdAt: -1 })
    .lean();

  const personal = [];
  const publicCoupons = [];

  for (const coupon of coupons) {
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
      continue;
    }

    const userUsageCount = await Transaction.countDocuments({
      userId,
      paymentStatus: 'success',
      'paymentData.couponCode': coupon.code,
    });
    if (userUsageCount >= (coupon.perUserLimit || 1)) {
      continue;
    }

    const summary = {
      ...formatCouponSummary(coupon),
      discountLabel: getDiscountLabel(coupon),
      eligible: true,
      ineligibleReason: '',
      discountAmount: null,
      finalAmount: null,
    };

    if (amount != null && amount > 0) {
      if (amount < (coupon.minOrderAmount || 0)) {
        summary.eligible = false;
        summary.ineligibleReason = `Minimum order ₹${Number(coupon.minOrderAmount || 0).toLocaleString('en-IN')}`;
      } else {
        const preview = calculateDiscount(coupon, amount);
        summary.discountAmount = preview.discountAmount;
        summary.finalAmount = preview.finalAmount;
      }
    }

    if (coupon.couponFor === 'single_user') {
      personal.push(summary);
    } else {
      publicCoupons.push(summary);
    }
  }

  return {
    personal,
    public: publicCoupons,
    all: [...personal, ...publicCoupons],
  };
};
