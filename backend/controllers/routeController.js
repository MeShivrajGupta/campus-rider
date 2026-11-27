'use strict';

const mongoose = require('mongoose');
const Route = require('../models/Route');
const Bus = require('../models/Bus');
const Booking = require('../models/Booking');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

async function verifyBuses(busIds) {
  const ids = [...new Set((busIds || []).map(String))];
  if (!ids.length) return [];
  const buses = await Bus.find({ _id: { $in: ids } });
  if (buses.length !== ids.length) {
    throw new ApiError(400, 'One or more assigned buses do not exist.');
  }
  return buses.map((bus) => bus.id);
}

async function replaceStops(route, requestedStops) {
  const currentIds = new Set(route.stops.map((stop) => stop.id));
  const retainedIds = new Set();
  const nextStops = [];

  for (const requestedStop of requestedStops) {
    const { _id, name, address, order, isActive } = requestedStop;
    if (_id) {
      if (!mongoose.isValidObjectId(_id) || !currentIds.has(String(_id))) {
        throw new ApiError(400, 'A supplied stop identifier does not belong to this route.');
      }
      if (retainedIds.has(String(_id))) {
        throw new ApiError(400, 'A stop identifier may only appear once.');
      }
      retainedIds.add(String(_id));
      const currentStop = route.stops.id(_id);
      nextStops.push({
        _id,
        name,
        address: address === undefined ? currentStop.address : address,
        order,
        isActive: isActive === undefined ? currentStop.isActive : isActive
      });
    } else {
      nextStops.push({ name, address, order, isActive });
    }
  }

  for (const stop of route.stops) {
    if (!retainedIds.has(stop.id)) {
      const [bookingReference, userReference] = await Promise.all([
        Booking.exists({ routeId: route.id, stopId: stop.id }),
        User.exists({ routeId: route.id, stopId: stop.id })
      ]);
      if (bookingReference || userReference) {
        throw new ApiError(409, 'Stops with bookings or passenger assignments cannot be removed; deactivate them instead.');
      }
    }
  }
  route.stops = nextStops;
}

const listRoutes = asyncHandler(async (_req, res) => {
  const routes = await Route.find().populate('assignedBuses').sort({ routeName: 1 });
  res.json({ success: true, data: routes });
});

const getRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id).populate('assignedBuses');
  if (!route) throw new ApiError(404, 'Route not found.');
  res.json({ success: true, data: route });
});

const createRoute = asyncHandler(async (req, res) => {
  const { routeName, startingPoint, destination, stops, assignedBuses } = req.body;
  const busIds = await verifyBuses(assignedBuses);
  const route = await Route.create({
    routeName, startingPoint, destination, stops, assignedBuses: busIds
  });
  await route.populate('assignedBuses');
  res.status(201).json({ success: true, data: route });
});

const updateRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');

  const { routeName, startingPoint, destination, stops, assignedBuses } = req.body;
  const busIds = assignedBuses === undefined ? undefined : await verifyBuses(assignedBuses);
  if (routeName !== undefined) route.routeName = routeName;
  if (startingPoint !== undefined) route.startingPoint = startingPoint;
  if (destination !== undefined) route.destination = destination;
  if (stops !== undefined) await replaceStops(route, stops);
  if (busIds !== undefined) {
    if (await Booking.exists({
      routeId: route.id,
      busId: { $nin: busIds },
      status: 'confirmed'
    })) {
      throw new ApiError(409, 'Buses with confirmed bookings cannot be unassigned from this route.');
    }
    route.assignedBuses = busIds;
  }
  await route.save();
  await route.populate('assignedBuses');
  res.json({ success: true, data: route });
});

const deleteRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');
  if (await Booking.exists({ routeId: route.id })) {
    throw new ApiError(409, 'A route with booking history cannot be deleted.');
  }
  if (await User.exists({ routeId: route.id })) {
    throw new ApiError(409, 'A route with passenger assignments cannot be deleted.');
  }
  await route.deleteOne();
  res.status(204).send();
});

const listStops = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id).select('stops');
  if (!route) throw new ApiError(404, 'Route not found.');
  res.json({ success: true, data: route.stops });
});

const addStop = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');
  route.stops.push({
    name: req.body.name,
    address: req.body.address,
    order: req.body.order,
    isActive: req.body.isActive
  });
  await route.save();
  res.status(201).json({ success: true, data: route.stops[route.stops.length - 1] });
});

const updateStop = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');
  const stop = route.stops.id(req.params.stopId);
  if (!stop) throw new ApiError(404, 'Stop not found on this route.');

  const { name, address, order, isActive } = req.body;
  if (isActive === false && await User.exists({ routeId: route.id, stopId: stop.id, isActive: { $ne: false } })) {
    throw new ApiError(409, 'Reassign passengers before deactivating this stop.');
  }
  if (name !== undefined) stop.name = name;
  if (address !== undefined) stop.address = address;
  if (order !== undefined) stop.order = order;
  if (isActive !== undefined) stop.isActive = isActive;
  await route.save();
  res.json({ success: true, data: stop });
});

const deleteStop = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.stopId)) {
    throw new ApiError(400, 'Stop identifier is invalid.');
  }
  const route = await Route.findById(req.params.id);
  if (!route) throw new ApiError(404, 'Route not found.');
  const stop = route.stops.id(req.params.stopId);
  if (!stop) throw new ApiError(404, 'Stop not found on this route.');
  if (await Booking.exists({ routeId: route.id, stopId: stop.id })) {
    throw new ApiError(409, 'A stop with booking history cannot be deleted; deactivate it instead.');
  }
  if (await User.exists({ routeId: route.id, stopId: stop.id })) {
    throw new ApiError(409, 'A stop with passenger assignments cannot be deleted; reassign passengers first.');
  }
  stop.deleteOne();
  await route.save();
  res.status(204).send();
});

module.exports = {
  listRoutes, getRoute, createRoute, updateRoute, deleteRoute,
  listStops, addStop, updateStop, deleteStop
};
