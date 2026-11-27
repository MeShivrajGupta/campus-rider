'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/busController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const adminOnly = [authenticate, authorize('admin')];
const idParam = param('id').isMongoId();

router.get('/', controller.listBuses);
router.get('/:id/availability', [
  param('id').isMongoId(),
  query('bookingDate').exists().bail().matches(/^\d{4}-\d{2}-\d{2}$/),
  validate
], controller.getAvailability);
router.get('/:id', [idParam, validate], controller.getBus);
router.post('/', [...adminOnly,
  body('busNumber').trim().notEmpty().isLength({ max: 30 }),
  body('busName').trim().notEmpty().isLength({ max: 100 }),
  body('totalSeats').isInt({ min: 1, max: 300 }),
  body('busType').trim().notEmpty().isLength({ max: 50 }),
  body('departureTime').matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('driverName').optional({ values: 'null' }).trim().isLength({ max: 100 }),
  body('status').optional().isIn(['active', 'inactive', 'maintenance']),
  validate
], controller.createBus);
router.put('/:id', [...adminOnly, idParam,
  body('busNumber').optional().trim().notEmpty().isLength({ max: 30 }),
  body('busName').optional().trim().notEmpty().isLength({ max: 100 }),
  body('totalSeats').optional().isInt({ min: 1, max: 300 }),
  body('busType').optional().trim().notEmpty().isLength({ max: 50 }),
  body('departureTime').optional({ values: 'null' }).matches(/^([01]\d|2[0-3]):[0-5]\d$/),
  body('driverName').optional({ values: 'null' }).trim().isLength({ max: 100 }),
  body('status').optional().isIn(['active', 'inactive', 'maintenance']),
  validate
], controller.updateBus);
router.delete('/:id', [...adminOnly, idParam, validate], controller.deleteBus);

module.exports = router;
