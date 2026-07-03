import { getErrorMessage } from '../types/helpers';
const crypto = require("crypto");

const razorpay = require(
    "../config/razorpay"
);

const Payment = require(
    "../models/payment.model"
);

class RazorpayService {

    static resolvePaymentMethodLabel(razorpayPayment) {
        if (!razorpayPayment) return 'Unknown';

        const method = String(razorpayPayment.method || '').toLowerCase();

        if (method === 'upi') {
            return 'UPI';
        }

        if (method === 'netbanking') {
            const bank = razorpayPayment.bank;
            return bank ? `Netbanking (${String(bank).toUpperCase()})` : 'Netbanking';
        }

        if (method === 'card') {
            const cardType = razorpayPayment.card?.type;
            const network = razorpayPayment.card?.network;
            if (cardType === 'credit') {
                return network ? `${network} Credit Card` : 'Credit Card';
            }
            if (cardType === 'debit') {
                return network ? `${network} Debit Card` : 'Debit Card';
            }
            return network ? `${network} Card` : 'Card';
        }

        if (method === 'wallet') {
            const wallet = razorpayPayment.wallet;
            return wallet ? `Wallet (${wallet})` : 'Wallet';
        }

        if (method === 'emi') {
            return 'EMI';
        }

        return method
            ? method.charAt(0).toUpperCase() + method.slice(1)
            : 'Unknown';
    }

    static async fetchPaymentById(paymentId) {
        if (!paymentId) return null;
        return razorpay.payments.fetch(paymentId);
    }

    static async createOrder({
        amount,
        userId,
        email,
        mobile,
        orderType,
        orderRef,
        notes = {},
    }) {
        try {
            const options = {
                amount: amount * 100,
                currency: "INR",
                receipt:
                    "receipt_" + Date.now(),
                notes,
            };

            const order =
                await razorpay.orders.create(
                    options
                );


            const paymentPayload = {
                userId,
                orderType,
                orderRef,
                amount,
                razorpayOrderId: order.id,
                paymentStatus: "created",
                notes,
            };
            if (email) paymentPayload.email = email;
            if (mobile) paymentPayload.mobile = mobile;

            const payment = await Payment.create(paymentPayload);

            return {
                success: true,
                order,
                payment,
            };
        } catch (error: unknown) {
            return {
                success: false,
                message: getErrorMessage(error),
            };
        }
    }

    /*
    |--------------------------------------------------------------------------
    | VERIFY PAYMENT
    |--------------------------------------------------------------------------
    */

    static async verifyPayment({
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
    }) {
        try {
            const generatedSignature =
                crypto
                    .createHmac(
                        "sha256",
                        process.env
                            .RAZORPAY_KEY_SECRET
                    )
                    .update(
                        razorpay_order_id +
                        "|" +
                        razorpay_payment_id
                    )
                    .digest("hex");

            const isValid =
                generatedSignature ===
                razorpay_signature;

            if (!isValid) {
                return {
                    success: false,
                    message:
                        "Invalid payment",
                };
            }

            const razorpayPayment = await RazorpayService.fetchPaymentById(razorpay_payment_id);
            const paymentMethod = RazorpayService.resolvePaymentMethodLabel(razorpayPayment);

            const payment =
                await Payment.findOneAndUpdate(
                    {
                        razorpayOrderId:
                            razorpay_order_id,
                    },
                    {
                        razorpayPaymentId:
                            razorpay_payment_id,

                        razorpaySignature:
                            razorpay_signature,

                        paymentStatus:
                            "paid",
                        paymentMethod,
                        paymentData: razorpayPayment,
                    },
                    {
                        new: true,
                    }
                );

            return {
                success: true,
                payment,
                paymentMethod,
                razorpayPayment,
            };
        } catch (error: unknown) {
            return {
                success: false,
                message: getErrorMessage(error),
            };
        }
    }

    /*
    |--------------------------------------------------------------------------
    | CREATE SUBSCRIPTION (RECURRING / AUTOPAY)
    |--------------------------------------------------------------------------
    */

    static async createSubscription({
        planName,
        amount,
        durationType,
        userId,
        orderRef,
        email,
        mobile,
        notes = {}
    }) {
        try {
            const amountInPaise = amount * 100;
            
            // 1. Get or create Razorpay Plan
            const plansList = await razorpay.plans.all();
            let razorpayPlan = (plansList.items || []).find(p => 
                p.item.name === planName && 
                p.item.amount === amountInPaise
            );
            
            if (!razorpayPlan) {
                razorpayPlan = await razorpay.plans.create({
                    period: durationType === 'annual' ? 'yearly' : 'monthly',
                    interval: 1,
                    item: {
                        name: planName,
                        amount: amountInPaise,
                        currency: 'INR'
                    }
                });
            }
            
            // 2. Create Subscription in Razorpay
            const totalCount = durationType === 'annual' ? 5 : 12; // Charge for 5 years or 12 months
            const subscriptionPayload = {
                plan_id: razorpayPlan.id,
                customer_notify: 1,
                total_count: totalCount,
                notes,
            };

            if (email || mobile) {
                subscriptionPayload.notify_info = {};
                if (email) subscriptionPayload.notify_info.notify_email = email;
                if (mobile) {
                    const digits = String(mobile).replace(/\D/g, '');
                    subscriptionPayload.notify_info.notify_phone =
                        digits.length === 12 && digits.startsWith('91')
                            ? digits.slice(2)
                            : digits.length > 10 && digits.startsWith('91')
                                ? digits.slice(-10)
                                : digits;
                }
            }

            const subscription = await razorpay.subscriptions.create(subscriptionPayload);
            
            // 3. Save payment record
            const payment = await Payment.create({
                userId,
                orderType: "recurring_subscription",
                orderRef,
                amount,
                razorpayOrderId: subscription.id, // Store subscription ID as order ID for compatibility
                paymentStatus: "created",
                notes: { ...notes, razorpayPlanId: razorpayPlan.id, totalCount }
            });
            
            return {
                success: true,
                subscription,
                payment
            };
        } catch (error: unknown) {
            console.error("Razorpay createSubscription error details:", error);
            return {
                success: false,
                message: getErrorMessage(error)
            };
        }
    }

    /*
    |--------------------------------------------------------------------------
    | VERIFY SUBSCRIPTION PAYMENT
    |--------------------------------------------------------------------------
    */

    static async verifySubscriptionPayment({
        razorpay_subscription_id,
        razorpay_payment_id,
        razorpay_signature
    }) {
        try {
            const generatedSignature = crypto
                .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
                .update(razorpay_payment_id + "|" + razorpay_subscription_id)
                .digest("hex");

            const isValid = generatedSignature === razorpay_signature;

            if (!isValid) {
                return {
                    success: false,
                    message: "Invalid subscription payment signature",
                };
            }

            const razorpayPayment = await RazorpayService.fetchPaymentById(razorpay_payment_id);
            const paymentMethod = RazorpayService.resolvePaymentMethodLabel(razorpayPayment);

            const payment = await Payment.findOneAndUpdate(
                {
                    razorpayOrderId: razorpay_subscription_id,
                },
                {
                    razorpayPaymentId: razorpay_payment_id,
                    razorpaySignature: razorpay_signature,
                    paymentStatus: "paid",
                    paymentMethod,
                    paymentData: razorpayPayment,
                },
                {
                    new: true,
                }
            );

            return {
                success: true,
                payment,
                paymentMethod,
                razorpayPayment,
            };
        } catch (error: unknown) {
            return {
                success: false,
                message: getErrorMessage(error),
            };
        }
    }

    /*
    |--------------------------------------------------------------------------
    | FETCH PAYMENT STATUS
    |--------------------------------------------------------------------------
    */

    static async syncPayment(
        razorpayOrderId
    ) {
        try {
            const response =
                await razorpay.orders.fetchPayments(
                    razorpayOrderId
                );

            if (
                response.items.length > 0
            ) {
                const paymentInfo =
                    response.items[0];

                let status = "pending";

                if (
                    paymentInfo.status ===
                    "captured"
                ) {
                    status = "paid";
                }

                if (
                    paymentInfo.status ===
                    "failed"
                ) {
                    status = "failed";
                }

                const payment =
                    await Payment.findOneAndUpdate(
                        {
                            razorpayOrderId,
                        },
                        {
                            paymentStatus:
                                status,

                            razorpayPaymentId:
                                paymentInfo.id,

                            paymentData:
                                paymentInfo,
                        },
                        {
                            new: true,
                        }
                    );

                return {
                    success: true,
                    payment,
                };
            }

            return {
                success: false,
                message:
                    "Payment not found",
            };
        } catch (error: unknown) {
            return {
                success: false,
                message: getErrorMessage(error),
            };
        }
    }
}

module.exports = RazorpayService;