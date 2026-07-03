const express = require("express");
const router = express.Router();

const {
    addTestimonial,
    getTestimonials,
    getTestimonial,
    updateTestimonial,
    deleteTestimonial,
} = require('../../controller/admin/testimonial.controller');


router.route("/")
    .get(getTestimonials)
    .post(addTestimonial)

router.route("/:id")
    .get(getTestimonial)
    .put(updateTestimonial)
    .delete(deleteTestimonial)

module.exports = router;