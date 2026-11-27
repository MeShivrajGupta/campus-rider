'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/userController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.get('/', [
  query('role').optional().isIn(['admin', 'student', 'faculty']),
  query('isActive').optional().isBoolean(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  validate
], controller.listUsers);
router.post('/', [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 12, max: 128 }),
  body('role').isIn(['student', 'faculty']),
  body('enrollmentNumber').custom((value, { req }) => {
    if (req.body.role === 'student' && !String(value || '').trim()) {
      throw new Error('Enrollment number is required for students.');
    }
    return value === undefined || String(value).trim().length <= 40;
  }),
  body('department').optional().trim().isLength({ max: 100 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('routeId').optional({ values: 'null' }).isMongoId(),
  body('stopId').optional({ values: 'null' }).isMongoId(),
  validate
], controller.createUser);
router.put('/:id', [
  param('id').isMongoId(),
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('email').optional().trim().isEmail().normalizeEmail(),
  body('password').optional().isString().isLength({ min: 12, max: 128 }),
  body('enrollmentNumber').optional().trim().isLength({ max: 40 }),
  body('department').optional().trim().isLength({ max: 100 }),
  body('phone').optional({ values: 'null' }).trim().isLength({ max: 30 }),
  body('routeId').optional({ values: 'null' }).isMongoId(),
  body('stopId').optional({ values: 'null' }).isMongoId(),
  validate
], controller.updateUser);
router.patch('/:id/status', [
  param('id').isMongoId(),
  body('isActive').isBoolean(),
  validate
], controller.updateUserStatus);

module.exports = router;
