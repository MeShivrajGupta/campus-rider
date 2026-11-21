'use strict';

const express = require('express');
const { body, param } = require('express-validator');
const controller = require('../controllers/routeController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const router = express.Router();
const adminOnly = [authenticate, authorize('admin')];
const idParam = param('id').isMongoId();
const stopIdParam = param('stopId').isMongoId();
const stopList = body('stops').optional().isArray({ max: 100 });
const assignedBuses = body('assignedBuses').optional().isArray({ max: 3 });
const routeFields = [
  body('routeName').trim().notEmpty().isLength({ max: 100 }),
  body('startingPoint').trim().notEmpty().isLength({ max: 150 }),
  body('destination').trim().notEmpty().isLength({ max: 150 })
];
const stopFields = [
  body('name').trim().notEmpty().isLength({ max: 100 }),
  body('address').optional().trim().isLength({ max: 250 }),
  body('order').isInt({ min: 0 }),
  body('isActive').optional().isBoolean()
];

router.get('/', controller.listRoutes);
router.get('/:id/stops', [idParam, validate], controller.listStops);
router.get('/:id', [idParam, validate], controller.getRoute);
router.post('/', [...adminOnly, ...routeFields, stopList, assignedBuses,
  body('stops.*.name').if(body('stops').exists()).trim().notEmpty().isLength({ max: 100 }),
  body('stops.*.order').if(body('stops').exists()).isInt({ min: 0 }),
  validate
], controller.createRoute);
router.put('/:id', [...adminOnly, idParam,
  body('routeName').optional().trim().notEmpty().isLength({ max: 100 }),
  body('startingPoint').optional().trim().notEmpty().isLength({ max: 150 }),
  body('destination').optional().trim().notEmpty().isLength({ max: 150 }),
  stopList, assignedBuses,
  body('stops.*.name').if(body('stops').exists()).trim().notEmpty().isLength({ max: 100 }),
  body('stops.*.order').if(body('stops').exists()).isInt({ min: 0 }),
  validate
], controller.updateRoute);
router.delete('/:id', [...adminOnly, idParam, validate], controller.deleteRoute);

router.post('/:id/stops', [...adminOnly, idParam, ...stopFields, validate], controller.addStop);
router.put('/:id/stops/:stopId', [...adminOnly, idParam, stopIdParam,
  body('name').optional().trim().notEmpty().isLength({ max: 100 }),
  body('address').optional().trim().isLength({ max: 250 }),
  body('order').optional().isInt({ min: 0 }),
  body('isActive').optional().isBoolean(),
  validate
], controller.updateStop);
router.delete('/:id/stops/:stopId', [...adminOnly, idParam, stopIdParam, validate], controller.deleteStop);

module.exports = router;
