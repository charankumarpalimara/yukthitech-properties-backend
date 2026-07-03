import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const crypto = require('crypto');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const SubscriptionPlansHistory = require('../../services/subscriptionHistory.service');
const UserLogs = require('../../models/userLog.model');
const User = require('../../models/user.model');
const notificationService = require('../../services/notification.service');
const { sendEmail } = require('../../config/mail');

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

exports.getAllSubscriptionHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { usedProperties, totalLimit, mainLimit, topupLimit, data, pagination, activePlanDetails } = await SubscriptionPlansHistory.getAllSubscriptionHistory(
        req.user.id,
        req.query
    );

    res.status(200).json({
        success: true,
        count: data.length,
        data: data,
        activePlanDetails,
        metadata: {
            usedProperties,
            totalLimit,
            mainLimit,
            topupLimit,
        },
        pagination
    });
});

exports.getSubscriptionHistoryById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const data = await SubscriptionPlansHistory.getSubscriptionHistoryById(req.params.id);

    if (!data || !data.subscriptionHistory) {
        return next(new ErrorResponse(`Subscription history not found`, 404));
    }

    res.status(200).json({
        success: true,
        data: {
            subscriptionHistory: data.subscriptionHistory,
            transaction: data.transaction
        }
    });
});


exports.CreateSubscriptionHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { planId, startDate, endDate, price, paymentStatus, paymentMethod, durationType, couponCode } = req.body;


    const subscriptionHistory = await SubscriptionPlansHistory.createSubscriptionHistory({
        userId: req.user.id,
        planId,
        startDate,
        endDate,
        price,
        paymentMethod,
        paymentStatus,
        durationType,
        couponCode,
        status: 'active',
    });

    // Log the initiated subscription
    if (subscriptionHistory && subscriptionHistory.subscriptionHistory) {
        await UserLogs.create({
            userId: req.user.id,
            action: 'Subscribe Plan',
            subject: `Initiated subscription to plan: ${subscriptionHistory.subscriptionHistory.plan?.name || 'Unknown'}`
        });
    }

    res.status(200).json({
        success: true,
        data: subscriptionHistory
    });
});


exports.VerifySubscriptionPayment =
    asyncHandler(
        async (req: Request, res: Response, next: NextFunction) => {
            const {
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature,
                razorpay_subscription_id,
            } = req.body;

            /*
            |--------------------------------------------------------------------------
            | VERIFY PAYMENT
            |--------------------------------------------------------------------------
            */

            const response =
                await SubscriptionPlansHistory.verifySubscriptionPayment(
                    {
                        razorpay_order_id,
                        razorpay_payment_id,
                        razorpay_signature,
                        razorpay_subscription_id,
                    }
                );

            if (response && response.subscription) {
                await UserLogs.create({
                    userId: req.user.id,
                    action: 'Subscribe Plan',
                    subject: `Subscribed to plan: ${response.subscription.plan?.name || 'Unknown'}`
                });
            }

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
                    "Payment verified successfully",

                data: response,
            });
        }
    );


exports.FailSubscriptionPayment =
    asyncHandler(
        async (req: Request, res: Response, next: NextFunction) => {
            const {
                razorpay_order_id,
                razorpay_subscription_id,
                error_code,
                error_description
            } = req.body;

            const response =
                await SubscriptionPlansHistory.failSubscriptionPayment(
                    {
                        razorpay_order_id,
                        razorpay_subscription_id,
                        error_code,
                        error_description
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


exports.RazorpayWebhook =
    asyncHandler(
        async (req: Request, res: Response) => {
            const secret =
                process.env
                    .RAZORPAY_WEBHOOK_SECRET;
            const shasum =
                crypto.createHmac("sha256", secret);
            shasum.update(req.body);
            const digest = shasum.digest("hex");
            const signature = req.headers["x-razorpay-signature"];
            if (digest !== signature) {
                return res.status(400).json({
                    success: false,
                });
            }
            const body = JSON.parse(
                req.body.toString()
            );
            const event =
                body.event;
            if (
                event ===
                "payment.captured"
            ) {
                const paymentEntity =
                    body.payload.payment
                        .entity;
                // your logic
            }

            res.status(200).json({
                success: true,
            });
        }
    );