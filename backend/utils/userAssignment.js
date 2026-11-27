'use strict';

const Route = require('../models/Route');
const ApiError = require('./ApiError');

async function validateAssignment(routeId, stopId) {
  if (!routeId && !stopId) return { routeId: null, stopId: null };
  if (!routeId || !stopId) {
    throw new ApiError(400, 'Select both a route and an active pickup stop.');
  }

  const route = await Route.findById(routeId);
  if (!route) throw new ApiError(400, 'The selected route does not exist.');
  const stop = route.stops.id(stopId);
  if (!stop || !stop.isActive) {
    throw new ApiError(400, 'The selected pickup stop is not active on this route.');
  }
  return { routeId: route.id, stopId: stop.id };
}

module.exports = validateAssignment;
