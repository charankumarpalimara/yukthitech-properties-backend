const mongoose = require("mongoose");
const SubscriptionPlansHistory = require("../models/subscriptionPlanHistory.model");
const Transaction = require("../models/transaction.model");
const User = require("../models/user.model");
const SubscriptionPlans = require("../models/subscriptionPlan.model");
const Features = require("../models/subscriptionFeature.model");
const Property = require("../models/property.model");
const RazorpayService = require("./razorpay.service");
const Payment = require("../models/payment.model");
const couponService = require("./coupon.service");

exports.getAllSubscriptionHistory = async (userId: string, options = {}) => {
  const user = new mongoose.Types.ObjectId(userId);
  if (!user) throw new Error("Invalid User Id");

  const page = parseInt(options.page, 10) || 1;
  const limit = parseInt(options.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const now = new Date();
  const [propertyCount, limitResult, results, activePlan] = await Promise.all([
    Property.countDocuments({ userId: user }),

    SubscriptionPlansHistory.aggregate([
      {
        $match: {
          userId: user,
          status: "active",
          startDate: { $lte: now },
          endDate: { $gte: now },
        },
      },
      {
        $group: {
          _id: "$plan.planType",
          limit: { $sum: "$plan.propertyLimit" },
        },
      },
    ]),

    SubscriptionPlansHistory.aggregate([
      {
        $match: {
          userId: user,
        },
      },

      { $sort: { createdAt: -1 } },
      {
        $facet: {
          data: [
            { $skip: skip },
            { $limit: limit },
            {
              $lookup: {
                from: "transactions",
                let: { tId: "$transactionId" },
                pipeline: [
                  {
                    $match: {
                      $expr: { $eq: ["$_id", "$$tId"] },
                    },
                  },
                  {
                    $project: {
                      paymentMethod: 1,
                      transactionId: 1,
                      paymentStatus: 1,
                    },
                  },
                ],
                as: "transaction",
              },
            },
            {
              $unwind: {
                path: "$transaction",
                preserveNullAndEmptyArrays: true,
              },
            },
            {
              $project: {
                startDate: 1,
                endDate: 1,
                status: 1,
                paymentStatus: 1,
                plan: 1,
                transaction: 1,
                createdAt: 1,
              },
            },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ]),

    SubscriptionPlansHistory.find({ userId: user, status: "active" }),
  ]);

  const data = results[0].data;
  const total = results[0].totalCount[0]?.count || 0;

  let activePlanDetails = activePlan.find(
    (sub: Record<string, unknown>) => sub.plan?.planType === "regular",
  );

  const mainLimit = limitResult.find((r) => r._id === "regular")?.limit || 0;
  const topupLimit = limitResult.find((r) => r._id === "topup")?.limit || 0;
  console.log(activePlanDetails, "activePlanDetails");
  console.log(mainLimit, "mainLimit");
  console.log(topupLimit, "topupLimit");
  const totalLimit = mainLimit + topupLimit;

  const propertyCountValue = propertyCount || 0;
  return {
    data,
    usedProperties: propertyCountValue,
    activePlanDetails,
    totalLimit,
    mainLimit,
    topupLimit,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  };
};

exports.getSubscriberDetails = async (userId: string, options = {}) => {
  const user = await User.findById(userId)
    .select("name email role createdAt")
    .lean();
  if (!user) throw new Error("Subscriber not found");

  const history = await exports.getAllSubscriptionHistory(userId, options);

  return {
    user,
    ...history,
  };
};

const SUBSCRIBER_LIST_PROJECT = {
  startDate: 1,
  endDate: 1,
  status: 1,
  paymentStatus: 1,
  plan: {
    name: "$plan.name",
    price: "$plan.price",
    planType: "$plan.planType",
    propertyLimit: "$plan.propertyLimit",
  },
  createdAt: 1,
  user: { name: 1, email: 1, _id: 1 },
};

const escapeRegex = (value = "") =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildSearchMatch = (search) => {
  const term = String(search || "").trim();
  if (!term) return null;
  const regex = new RegExp(escapeRegex(term), "i");
  return {
    $or: [
      { "user.name": regex },
      { "user.email": regex },
      { "plan.name": regex },
    ],
  };
};

const buildLatestSubscriberPipeline = () => [
  {
    $addFields: {
      statusWeight: {
        $switch: {
          branches: [
            { case: { $eq: ["$status", "active"] }, then: 3 },
            { case: { $eq: ["$status", "pending"] }, then: 2 },
            { case: { $eq: ["$status", "expired"] }, then: 1 },
          ],
          default: 0,
        },
      },
    },
  },
  { $sort: { statusWeight: -1, createdAt: -1 } },
  {
    $group: {
      _id: "$userId",
      latestSub: { $first: "$$ROOT" },
    },
  },
  { $replaceRoot: { newRoot: "$latestSub" } },
  {
    $lookup: {
      from: "users",
      localField: "userId",
      foreignField: "_id",
      as: "user",
    },
  },
  { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
];

const getPaginatedSubscriberList = async (
  baseMatch,
  sortStage,
  options = {},
) => {
  const page = parseInt(options.page, 10) || 1;
  const limit = parseInt(options.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const matchStage = { ...baseMatch };
  const searchMatch = buildSearchMatch(options.search);
  if (searchMatch?.$or) {
    matchStage.$or = searchMatch.$or;
  }

  const pipeline = [
    ...buildLatestSubscriberPipeline(),
    { $match: matchStage },
    { $sort: sortStage },
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: limit },
          { $project: SUBSCRIBER_LIST_PROJECT },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  ];

  const results = await SubscriptionPlansHistory.aggregate(pipeline);
  const data = results[0]?.data || [];
  const total = results[0]?.totalCount[0]?.count || 0;

  return {
    data,
    count: data.length,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
    },
  };
};

/** Active subscribers whose plan ends within the next 30 days. */
exports.getExpiringSoonSubscribers = async (options = {}) => {
  const now = new Date();
  const in30Days = new Date(now);
  in30Days.setDate(in30Days.getDate() + 30);

  return getPaginatedSubscriberList(
    {
      status: "active",
      endDate: { $gte: now, $lte: in30Days },
    },
    { endDate: 1 },
    options,
  );
};

/** Expired subscribers with no active plan. */
exports.getRecentExpiredSubscribers = async (options = {}) => {
  const activeUserIds = await SubscriptionPlansHistory.distinct("userId", {
    status: "active",
  });

  return getPaginatedSubscriberList(
    {
      status: "expired",
      userId: { $nin: activeUserIds },
    },
    { endDate: -1 },
    options,
  );
};

exports.getSubscribersHistory = async (options = {}) => {
  const page = parseInt(options.page, 10) || 1;
  const limit = parseInt(options.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const pipeline = [...buildLatestSubscriberPipeline()];

  // 5. Construct the Match stage based on filters
  let matchStage = {};

  if (options.status && options.status !== "All") {
    matchStage.status = options.status;
  }

  if (options.plan && options.plan !== "All") {
    matchStage["plan.name"] = new RegExp(options.plan, "i");
  }

  const searchMatch = buildSearchMatch(options.search);
  if (searchMatch?.$or) {
    matchStage.$or = searchMatch.$or;
  }

  // Apply the Match stage if filters exist
  if (Object.keys(matchStage).length > 0) {
    pipeline.push({ $match: matchStage });
  }

  // 6. Sort by newest latest-subscriptions overall
  pipeline.push({ $sort: { createdAt: -1 } });

  // 7. Apply Pagination via Facet
  pipeline.push({
    $facet: {
      data: [
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            startDate: 1,
            endDate: 1,
            status: 1,
            paymentStatus: 1,
            plan: {
              name: "$plan.name",
              price: "$plan.price",
              planType: "$plan.planType",
              propertyLimit: "$plan.propertyLimit",
            },
            createdAt: 1,
            user: { name: 1, email: 1, _id: 1 },
          },
        },
      ],
      totalCount: [{ $count: "count" }],
      counts: [
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ],
    },
  });

  const results = await SubscriptionPlansHistory.aggregate(pipeline);

  const data = results[0].data;
  const total = results[0].totalCount[0]?.count || 0;
  const rawCounts = results[0].counts || [];

  const counts = {
    active: rawCounts.find((c) => c._id === "active")?.count || 0,
    expired: rawCounts.find((c) => c._id === "expired")?.count || 0,
    pending: rawCounts.find((c) => c._id === "pending")?.count || 0,
  };

  return {
    data,
    counts,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  };
};

exports.getSubscriptionHistoryById = async (id: string) => {
  const subscriptionHistory =
    await SubscriptionPlansHistory.findById(id).lean();
  if (!subscriptionHistory) return null;
  const transaction = await Transaction.findById(
    subscriptionHistory.transactionId,
  ).lean();
  return { subscriptionHistory, transaction };
};

exports.createSubscriptionHistory = async ({
  userId,
  planId,
  startDate,
  endDate,
  price,
  durationType,
  couponCode,
}) => {
  const [user, subscriptionPlans] = await Promise.all([
    User.findById(userId),
    SubscriptionPlans.findById(planId).populate("features"),
  ]);

  if (!user) {
    throw new Error("User not found");
  }

  if (!subscriptionPlans) {
    throw new Error("Plan not found");
  }

  const isTopupPlan = subscriptionPlans.planType === "topup";

  // Validate duration availability for regular plans only.
  if (!isTopupPlan) {
    if (
      durationType === "annual" &&
      !(
        subscriptionPlans.annualPropertyLimit > 0 ||
        subscriptionPlans.propertyLimit > 0
      )
    ) {
      throw new Error("Annual subscription is not available for this plan");
    }
    if (
      durationType === "monthly" &&
      !(
        subscriptionPlans.monthlyPropertyLimit > 0 ||
        subscriptionPlans.propertyLimit > 0
      )
    ) {
      throw new Error("Monthly subscription is not available for this plan");
    }
  }

  // Determine correct price and limit from plan (prevents tampering).
  const basePrice = isTopupPlan
    ? subscriptionPlans.monthlyPrice || subscriptionPlans.annualPrice || 0
    : durationType === "annual"
      ? subscriptionPlans.annualPrice
      : subscriptionPlans.monthlyPrice;
  const finalLimit = isTopupPlan
    ? subscriptionPlans.propertyLimit || 0
    : durationType === "annual"
      ? subscriptionPlans.annualPropertyLimit || subscriptionPlans.propertyLimit
      : subscriptionPlans.monthlyPropertyLimit ||
        subscriptionPlans.propertyLimit;

  let finalPrice = basePrice;
  let couponMeta = null;
  if (couponCode && basePrice > 0) {
    couponMeta = await couponService.validateCouponForOrder({
      code: couponCode,
      userId,
      orderAmount: basePrice,
      applicableTo: 'subscription',
    });
    finalPrice = couponMeta.finalAmount;
  }

  // Calculate end date if not provided
  let finalEndDate = endDate;
  if (isTopupPlan) {
    // Top-up validity must follow the active regular plan expiry.
    const now = new Date();
    const activeRegularPlan = await SubscriptionPlansHistory.findOne({
      userId,
      status: "active",
      "plan.planType": "regular",
      endDate: { $gte: now },
    })
      .sort({ endDate: -1 })
      .lean();

    if (!activeRegularPlan?.endDate) {
      throw new Error(
        "Top-up requires an active regular plan. Please purchase a regular plan first.",
      );
    }
    finalEndDate = new Date(activeRegularPlan.endDate);
  } else if (!finalEndDate) {
    const start = startDate ? new Date(startDate) : new Date();
    finalEndDate = new Date(start);
    if (durationType === "annual") {
      finalEndDate.setFullYear(finalEndDate.getFullYear() + 1);
    } else {
      finalEndDate.setMonth(finalEndDate.getMonth() + 1);
    }
  }

  try {
    let transactionId;
    let isUnique = false;

    while (!isUnique) {
      transactionId = `TXN-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)
        .toUpperCase()}`;

      const existingTransaction = await Transaction.findOne({
        transactionId,
      });

      if (!existingTransaction) {
        isUnique = true;
      }
    }

    const isRecurring =
      subscriptionPlans.planType === "regular" && finalPrice > 0;

    const transaction = await Transaction.create({
      userId,
      price: finalPrice,
      paymentStatus: "pending",
      paymentMethod: "pending",
      transactionId,
      orderType: "subscription",
      paymentData: couponMeta
        ? {
            couponCode: couponMeta.code,
            originalPrice: couponMeta.originalAmount,
            discountAmount: couponMeta.discountAmount,
          }
        : undefined,
    });

    const subscriptionHistory = await SubscriptionPlansHistory.create({
      plan: {
        planType: subscriptionPlans.planType,
        name: subscriptionPlans.name,
        listingPlacement:
          subscriptionPlans.listingPlacement || "premium_listing",
        propertyLimit: finalLimit,
        durationType: isTopupPlan ? "top-up" : durationType,
        features: (subscriptionPlans.features || []).map((f) => ({
          featureId: f._id,
          name: f.name,
          isIncluded: true,
        })),
        price: finalPrice,
      },
      userId,
      startDate: startDate || new Date(),
      endDate: finalEndDate,
      paymentStatus: "pending",
      status: "pending",
      transactionId: transaction._id,
    });

    console.log(subscriptionHistory);

    let paymentData;

    if (isRecurring) {
      const subResult = await RazorpayService.createSubscription({
        planName: `${subscriptionPlans.name} - ${durationType === "annual" ? "Annual" : "Monthly"} Subscription`,
        amount: finalPrice,
        durationType,
        userId,
        orderRef: subscriptionHistory._id,
        email: user.email,
        mobile: user.mobile,
        notes: {
          planId: String(planId),
          subscriptionId: String(subscriptionHistory._id),
          email: user.email || "",
          mobile: user.mobile || "",
        },
      });

      if (!subResult.success) {
        throw new Error(
          subResult.message || "Failed to create recurring subscription",
        );
      }

      transaction.razorpayOrderId = subResult.subscription.id;
      await transaction.save();

      paymentData = {
        subscriptionId: subResult.subscription.id,
        amount: finalPrice * 100, // in paise
        currency: "INR",
        razorpayKey: process.env.RAZORPAY_KEY_ID,
        isRecurring: true,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
      };
    } else {
      const razorpayOrder = await RazorpayService.createOrder({
        amount: finalPrice,
        userId,
        orderType: "subscription",
        orderRef: subscriptionHistory._id,
        paymentType: "subscription",
        notes: {
          planId: String(planId),
          subscriptionId: String(subscriptionHistory._id),
          email: user.email,
          mobile: user.mobile,
        },
      });

      transaction.razorpayOrderId = razorpayOrder.order.id;
      await transaction.save();

      paymentData = {
        orderId: razorpayOrder.order.id,
        amount: razorpayOrder.order.amount,
        currency: razorpayOrder.order.currency,
        razorpayKey: process.env.RAZORPAY_KEY_ID,
        isRecurring: false,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
      };
    }

    return {
      subscriptionHistory,
      transaction,
      payment: paymentData,
    };
  } catch (error: unknown) {
    throw error;
  }
};

exports.verifySubscriptionPayment = async ({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
  razorpay_subscription_id,
}) => {
  try {
    let verifyResponse;
    const orderIdOrSubId = razorpay_subscription_id || razorpay_order_id;

    if (razorpay_subscription_id) {
      verifyResponse = await RazorpayService.verifySubscriptionPayment({
        razorpay_subscription_id,
        razorpay_payment_id,
        razorpay_signature,
      });
    } else {
      verifyResponse = await RazorpayService.verifyPayment({
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      });
    }

    if (!verifyResponse.success) {
      throw new Error(verifyResponse.message || "Payment verification failed");
    }

    const payment = verifyResponse.payment;

    if (!payment) {
      throw new Error("Payment not found");
    }

    const paymentMethod = verifyResponse.paymentMethod || "Unknown";
    const razorpayPayment = verifyResponse.razorpayPayment;

    const existingTransaction = await Transaction.findOne({
      razorpayOrderId: orderIdOrSubId,
    });

    const transaction = await Transaction.findOneAndUpdate(
      {
        razorpayOrderId: orderIdOrSubId,
      },
      {
        paymentStatus: "success",
        paymentMethod,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        paymentData: {
          ...(existingTransaction?.paymentData || {}),
          razorpay: razorpayPayment,
        },
      },
      {
        new: true,
      },
    );

    if (!transaction) {
      throw new Error("Transaction not found");
    }

    if (transaction.paymentData?.couponCode) {
      await couponService.incrementCouponUsage(transaction.paymentData.couponCode);
    }
    const subscription = await SubscriptionPlansHistory.findByIdAndUpdate(
      payment.orderRef,
      {
        paymentStatus: "success",
        status: "active",
      },
      {
        new: true,
      },
    );
    // Expire previously active regular subscriptions only after successful payment.
    if (subscription?.plan?.planType === "regular" && subscription?.userId) {
      const supersededAt = new Date();
      await SubscriptionPlansHistory.updateMany(
        {
          userId: subscription.userId,
          status: "active",
          "plan.planType": "regular",
          _id: { $ne: subscription._id },
        },
        {
          $set: {
            status: "expired",
            endDate: supersededAt,
          },
        },
      );
    }

    const userId = transaction.userId || subscription?.userId;
    if (userId) {
      const user = await User.findById(userId);
      if (user) {
        user.type = "seller";
        // user.registered = true;
        await user.save();
      }
    }

    return {
      transaction,
      subscription,
    };
  } catch (error: unknown) {
    throw error;
  }
};

exports.failSubscriptionPayment = async ({
  razorpay_order_id,
  razorpay_subscription_id,
  error_code,
  error_description,
}) => {
  try {
    const orderIdOrSubId = razorpay_subscription_id || razorpay_order_id;

    // 1. Update Payment status
    const payment = await Payment.findOneAndUpdate(
      {
        razorpayOrderId: orderIdOrSubId,
      },
      {
        paymentStatus: "failed",
        notes: {
          errorCode: error_code,
          errorDescription: error_description,
        },
      },
      {
        new: true,
      },
    );

    if (!payment) {
      throw new Error("Payment record not found");
    }

    // 2. Update local Transaction status
    const transaction = await Transaction.findOneAndUpdate(
      {
        razorpayOrderId: orderIdOrSubId,
      },
      {
        paymentStatus: "failed",
        paymentData: { error_code, error_description },
      },
      {
        new: true,
      },
    );

    // 3. Update subscription history status
    const subscription = await SubscriptionPlansHistory.findByIdAndUpdate(
      payment.orderRef,
      {
        paymentStatus: "failed",
        status: "Cancelled",
      },
      {
        new: true,
      },
    );

    return {
      transaction,
      subscription,
    };
  } catch (error: unknown) {
    throw error;
  }
};

// exports.createSubscriptionHistory = async ({
//     userId,
//     planId,
//     startDate,
//     endDate,
//     price,
//     paymentStatus,
//     paymentMethod,
//     durationType,
//     status
// }) => {

//     const [user, subscriptionPlans] = await Promise.all([
//         User.findById(userId),
//         SubscriptionPlans.findById(planId).populate('features')
//     ]);

//     if (!user) throw new Error('User not found');
//     if (!subscriptionPlans) throw new Error('Plan not found');

//     try {
//         let transactionId;
//         let isUnique = false;

//         while (!isUnique) {
//             transactionId = `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
//             const existingTransaction = await Transaction.findOne({ transactionId });
//             if (!existingTransaction) {
//                 isUnique = true;
//             }
//         }

//         // If the new plan is a regular plan, expire existing active regular plans
//         if (subscriptionPlans.planType === 'regular') {
//             await SubscriptionPlansHistory.updateMany(
//                 { userId, status: 'active', 'plan.planType': 'regular' },
//                 { $set: { status: 'expired' } }
//             );
//         }

//         const transaction = await Transaction.create([{
//             userId,
//             price,
//             paymentStatus,
//             paymentMethod,
//             transactionId
//         }]);

//         const subscriptionHistory = await SubscriptionPlansHistory.create([{
//             plan: {
//                 planType: subscriptionPlans.planType,
//                 name: subscriptionPlans.name,
//                 propertyLimit: subscriptionPlans.propertyLimit,
//                 durationType: durationType,
//                 features: (subscriptionPlans.features || []).map((f) => ({
//                     featureId: f._id,
//                     name: f.name,
//                     isIncluded: true
//                 })),
//                 price: price
//             },
//             userId,
//             startDate,
//             endDate,
//             paymentStatus,
//             status,
//             transactionId: transaction[0]._id
//         }]);

//         return {
//             subscriptionHistory: subscriptionHistory[0],
//             transaction: transaction[0]
//         };
//     } catch (error: unknown) {
//         throw error;
//     }
// };
