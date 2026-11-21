'use strict';

const express = require('express');
const { query } = require('express-validator');
const { listUsers } = require('../controllers/userController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.get('/', authenticate, authorize('admin'), [
  query('role').optional().isIn(['admin', 'student', 'faculty']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate
], listUsers);

module.exports = router;
