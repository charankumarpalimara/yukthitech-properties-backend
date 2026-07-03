const express = require('express');
const {
    getAllSubscriptionPlans,
    getSubscriptionPlan,
    createSubscriptionPlan,
    updateSubscriptionPlan,
    deleteSubscriptionPlan,


    //features api
    getAllFeatures,
    createFeature,
    editFeature,
    deleteFeature
} = require('../../controller/admin/subscriptionPlan.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

// router.use(protect)
router.route('/')
    .get(getAllSubscriptionPlans)
    .post(createSubscriptionPlan);

router.route('/features')
    .get(getAllFeatures)
    .post(createFeature);

router.route('/features/:id')
    .put(editFeature)
    .delete(deleteFeature);

router.route('/:id')
    .get(getSubscriptionPlan)
    .put(updateSubscriptionPlan)
    .delete(deleteSubscriptionPlan);

module.exports = router;
