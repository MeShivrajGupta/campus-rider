'use strict';

const express = require('express');
const { body } = require('express-validator');
const { register, login, profile, updateProfile } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();

router.post('/register', [
  body('name').trim().isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 12, max: 128 }),
  body('role').optional().isIn(['student', 'faculty', 'admin']),
  body('enrollmentNumber').custom((value, { req }) => {
    if ((!req.body.role || req.body.role === 'student') && !String(value || '').trim()) {
      throw new Error('Enrollment number is required for students.');
    }
    return value === undefined || String(value).trim().length <= 40;
  }),
  body('department').optional().trim().isLength({ max: 100 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('routeId').optional().isMongoId(),
  body('stopId').optional().isMongoId(),
  validate
], register);

router.post('/login', [
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().notEmpty().isLength({ max: 128 }),
  validate
], login);
router.get('/profile', authenticate, profile);
router.patch('/profile', authenticate, [
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('phone').optional({ values: 'null' }).trim().isLength({ max: 30 }),
  body('currentPassword').optional().isString().isLength({ max: 128 }),
  body('newPassword').optional().isString().isLength({ min: 12, max: 128 }),
  body().custom((_, { req }) => {
    if (!req.body.name && req.body.phone === undefined && !req.body.newPassword) {
      throw new Error('Provide at least one profile field to update.');
    }
    if (Boolean(req.body.currentPassword) !== Boolean(req.body.newPassword)) {
      throw new Error('Enter both current and new passwords to change your password.');
    }
    return true;
  }),
  validate
], updateProfile);

module.exports = router;
