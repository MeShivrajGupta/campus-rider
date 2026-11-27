'use strict';

const express = require('express');
const { adminSummary } = require('../controllers/dashboardController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.get('/admin', authenticate, authorize('admin'), adminSummary);

module.exports = router;
