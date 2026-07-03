require('dotenv').config();
const Razorpay = require('razorpay');

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

async function test() {
  try {
    console.log("Testing Razorpay with Key ID:", process.env.RAZORPAY_KEY_ID);
    console.log("1. Fetching all plans...");
    const plans = await razorpay.plans.all();
    console.log("Plans fetched successfully, count:", plans.items?.length);
    
    console.log("2. Creating test plan...");
    const plan = await razorpay.plans.create({
      period: 'monthly',
      interval: 1,
      item: {
        name: "Test Subscription Plan",
        amount: 10000, // Rs 100
        currency: 'INR'
      }
    });
    console.log("Plan created successfully:", plan.id);
  } catch (err) {
    console.error("Razorpay Error:", err);
  }
}

test();
