import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
const SubscriptionHistoryService = require('../../services/subscriptionHistory.service')
const User = require("../../models/user.model");
const RazorpayService = require(
  "../../services/razorpay.service"
);
const notificationService = require("../../services/notification.service");
const { sendEmail } = require("../../config/mail");

const deliverUserAlert = async (userId: string, { title, body, type, data = {} }) => {
  try {
    const notifyResult = await notificationService.notifyUser(userId, {
      title,
      body,
      type,
      data,
    });

    if (notifyResult?.skipped) {
      await notificationService.saveNotification({
        recipient: userId,
        recipientModel: 'User',
        title,
        message: body,
        type,
        data,
      });
    }
  } catch (err: unknown) {
    console.error('Subscription alert notification failed:', getErrorMessage(err));
  }
};

const deliverUserEmail = async (user, subject, lines) => {
  if (!user?.email) return;
  try {
    await sendEmail(user.email, subject, lines.join('\n'));
  } catch (err: unknown) {
    console.error('Subscription alert email failed:', getErrorMessage(err));
  }
};
// @desc    Get all subscription plan history
// @route   GET /api/v1/subscription-plan-history
// @access  Public
exports.getAllSubscriptionPlanHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user.id;
    const subscriptionPlanHistory = await SubscriptionHistoryService.getAllSubscriptionHistory(userId);
    res.status(200).json({ success: true, data: subscriptionPlanHistory });
});




exports.CreateSubscriptionHistory =
  asyncHandler(
    async (req: Request, res: Response, next: NextFunction) => {
      const { planId, startDate, endDate, price, durationType, couponCode } = req.body;

      const subscriptionHistory =
        await SubscriptionHistoryService.createSubscriptionHistory(
          {
            userId: req.user.id, planId, startDate, endDate, price, durationType, couponCode,
          }
        );
      await User.findByIdAndUpdate(
        req.user.id,
        {
          subscriptionHistoryId:
            subscriptionHistory
              .subscriptionHistory
              ._id,
        }
      );

      res.status(200).json({
        success: true,

        data:
          subscriptionHistory,
      });
    }
  );


  exports.VerifySubscriptionPayment =
    asyncHandler(
    async (req: Request, res: Response) => {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature, razorpay_subscription_id } = req.body;

      const response =
        await SubscriptionHistoryService.verifySubscriptionPayment(
          {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            razorpay_subscription_id,
          }
        );

      const user = await User.findById(req.user.id).select('name email');
      const planName = response.subscription?.plan?.name || 'Subscription plan';
      const planPrice = response.subscription?.plan?.price;
      const successTitle = 'Subscription Activated! 🚀';
      const successBody = `Your ${planName} subscription is now active. Enjoy your benefits!`;

      await deliverUserAlert(req.user.id, {
        title: successTitle,
        body: successBody,
        type: 'subscription',
        data: { event: 'subscription_activated', plan: planName },
      });

      await deliverUserEmail(user, successTitle, [
        `Hello ${user?.name || 'Subscriber'},`,
        '',
        successBody,
        '',
        `Plan: ${planName}`,
        planPrice != null ? `Amount paid: ₹${Number(planPrice).toLocaleString('en-IN')}` : '',
        response.subscription?.endDate
          ? `Valid until: ${new Date(response.subscription.endDate).toLocaleDateString('en-IN')}`
          : '',
        '',
        'Thank you for subscribing to Sherla Properties.',
        '',
        'Sherla Properties Team',
      ]);

      res.status(200).json({
        success: true,

        message:
          "Subscription activated successfully",

        data: response,
      });
    }
  );


  exports.FailSubscriptionPayment =
    asyncHandler(
    async (req: Request, res: Response) => {
      const { razorpay_order_id, razorpay_subscription_id, error_code, error_description } = req.body;

      const response =
        await SubscriptionHistoryService.failSubscriptionPayment(
          {
            razorpay_order_id,
            razorpay_subscription_id,
            error_code,
            error_description,
          }
        );

      const user = await User.findById(req.user.id).select('name email');
      const planName = response.subscription?.plan?.name || 'Subscription plan';
      const failTitle = 'Subscription Payment Failed';
      const failBody = `Payment for ${planName} could not be completed. Please try again.`;

      await deliverUserAlert(req.user.id, {
        title: failTitle,
        body: failBody,
        type: 'payment',
        data: {
          event: 'subscription_payment_failed',
          plan: planName,
          error_code: error_code || '',
        },
      });

      await deliverUserEmail(user, failTitle, [
        `Hello ${user?.name || 'Subscriber'},`,
        '',
        failBody,
        '',
        `Plan: ${planName}`,
        error_description ? `Reason: ${error_description}` : '',
        error_code ? `Error code: ${error_code}` : '',
        '',
        'You can retry the payment from your subscription page.',
        '',
        'Sherla Properties Team',
      ]);

      res.status(200).json({
        success: true,
        message: "Subscription payment marked as failed",
        data: response,
      });
    }
  );


// exports.CreateSubscriptionHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
//     const { planId, startDate, endDate, price, paymentStatus, paymentMethod, durationType } = req.body;


      
//     const subscriptionHistory = await SubscriptionHistoryService.createSubscriptionHistory({
//         userId: req.user.id,
//         planId,
//         startDate,
//         endDate,
//         price,
//         paymentMethod,
//         paymentStatus:"pending",
//         durationType,
//         status: 'active',
//     });

//     // Update user with subscriptionHistoryId
//     await User.findByIdAndUpdate(req.user.id, {
//         subscriptionHistoryId: subscriptionHistory.subscriptionHistory._id
//     });

//     res.status(200).json({
//         success: true,
//         data: subscriptionHistory
//     });
// });