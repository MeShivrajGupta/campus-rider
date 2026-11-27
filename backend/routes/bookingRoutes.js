'use strict';

const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/bookingController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
router.use(authenticate);
const paginationQuery = [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 })
];

router.post('/', [
  body('userId').optional().isMongoId(),
  body('busId').isMongoId(),
  body('routeId').isMongoId(),
  body('stopId').isMongoId(),
  body('bookingDate').matches(/^\d{4}-\d{2}-\d{2}$/),
  body('seatNumber').optional().isInt({ min: 1 }),
  validate
], controller.createBooking);
router.get('/my-bookings', [...paginationQuery, validate], controller.listMyBookings);
router.get('/', authorize('admin'), [
  ...paginationQuery,
  query('status').optional().isIn(['confirmed', 'cancelled']),
  query('bookingDate').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  query('busId').optional().isMongoId(),
  validate
], controller.listBookings);
router.get('/:id', [param('id').isMongoId(), validate], controller.getBooking);
router.put('/:id/cancel', [param('id').isMongoId(), validate], controller.cancelBooking);
router.patch('/:id/status', authorize('admin'), [
  param('id').isMongoId(),
  body('status').isIn(['confirmed', 'cancelled']),
  validate
], controller.updateBookingStatus);

module.exports = router;
