const SubscriptionPlans = require('../models/subscriptionPlan.model');
const SubscriptionFeatures = require('../models/subscriptionFeature.model');
const SubscriptionPlansHistory = require('../models/subscriptionPlanHistory.model');

const User = require('../models/user.model');

exports.createSubscriptionPlan = async (planData) => {
    let plan = await SubscriptionPlans.create(planData);
    return plan;
};



exports.getAllSubscriptionPlans = async ({ type = 'buyer', status, planType } = {}) => {

    const planFilter = type === "buyer" ? { planType: "regular" } : {};
    if (status) {
        planFilter.status = status;
    }
    if (planType) {
        planFilter.planType = planType;
    }

    const [plans, allFeatures] = await Promise.all([
        SubscriptionPlans.find(planFilter).populate('features.featureId').lean(),
        SubscriptionFeatures.find().lean()
    ]);

    let plansWithSubscribers = await Promise.all(plans.map(async (plan) => {
        const mappedPlan = await this.mapPlanWithFeatures(plan);
        let subscribers = 0;
        let totalRevenue = 0;

        if (type === 'admin') {
            // Calculate subscribers and total revenue broken down by duration
            const stats = await SubscriptionPlansHistory.aggregate([
                {
                    $match: {
                        'plan.name': plan.name,
                        status: 'active'
                    }
                },
                {
                    $group: {
                        _id: '$plan.durationType',
                        count: { $sum: 1 },
                        revenue: { $sum: '$plan.price' }
                    }
                }
            ]);

            stats.forEach(s => {
                if (s._id === 'monthly') {
                    mappedPlan.monthlySubscribers = s.count;
                    mappedPlan.monthlyRevenue = s.revenue;
                } else if (s._id === 'annual') {
                    mappedPlan.annualSubscribers = s.count;
                    mappedPlan.annualRevenue = s.revenue;
                } else if (s._id === 'top-up' || s._id === 'topup') {
                    mappedPlan.topUpSubscribers = s.count;
                    mappedPlan.topUpRevenue = s.revenue;
                }
                subscribers += s.count;
                totalRevenue += s.revenue;
            });

            mappedPlan.subscribers = subscribers;
            mappedPlan.totalRevenue = totalRevenue;
            // Ensure zeros if no data found
            mappedPlan.monthlySubscribers = mappedPlan.monthlySubscribers || 0;
            mappedPlan.monthlyRevenue = mappedPlan.monthlyRevenue || 0;
            mappedPlan.annualSubscribers = mappedPlan.annualSubscribers || 0;
            mappedPlan.annualRevenue = mappedPlan.annualRevenue || 0;
        }

        return mappedPlan;
    }));

    return plansWithSubscribers;
};



exports.getSubscriptionPlanById = async (id: string) => {
    return await SubscriptionPlans.findById(id).populate('features.featureId').lean();
};



exports.updateSubscriptionPlan = async (id, updateData) => {
    const plan = await SubscriptionPlans.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true
    }).populate('features.featureId').lean();

    if (!plan) return null;
    return await this.mapPlanWithFeatures(plan);
};




exports.deleteSubscriptionPlan = async (id: string) => {
    const plan = await SubscriptionPlans.findById(id);
    if (!plan) return null;
    await plan.deleteOne();
    return true;
};



exports.createFeature = async (featureData) => {
    return await SubscriptionFeatures.create(featureData);
};



exports.getAllFeatures = async () => {
    return await SubscriptionFeatures.find().sort({ createdAt: -1 }).lean();
};



exports.updateFeature = async (id, updateData) => {
    return await SubscriptionFeatures.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true
    });
};



exports.deleteFeature = async (id: string) => {
    const feature = await SubscriptionFeatures.findById(id);
    if (!feature) return null;
    await feature.deleteOne();
    return true;
};


// Helper function to map features with isIncluded flag
exports.mapPlanWithFeatures = async (plan) => {
    const planFeatures = plan.features || [];

    const mappedFeatures = planFeatures.map(pf => {
        // Resolve the ID: prefer featureId reference, fallback to subdocument _id
        let id = pf.featureId?._id || pf.featureId || pf._id;
        if (id && typeof id === 'object' && id._id) id = id._id; // Handle nested _id objects if any

        return {
            _id: id ? id.toString() : null,
            name: pf.name || pf.featureId?.name || 'Feature',
            isIncluded: pf.isIncluded !== false // Respect the stored isIncluded flag
        };
    }).filter(f => f._id);

    return {
        ...plan,
        features: mappedFeatures
    };
};
