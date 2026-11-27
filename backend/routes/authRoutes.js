'use strict';

const express = require('express');
const { body } = require('express-validator');
const { register, login, profile } = require('../controllers/authController');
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

module.exports = router;
