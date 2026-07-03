const express = require('express');
const {
    getAllUsers,
    getUserById,
    updateStatus,
    exportUsers
} = require('../../controller/admin/user.controller');

const router = express.Router();

router.route('/').get(getAllUsers);
router.route('/export').get(exportUsers);
router.route('/:id').get(getUserById);
router.route('/status/:id').put(updateStatus);

module.exports = router;
