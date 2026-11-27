'use strict';

const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parseBookingDate = require('../utils/bookingDate');
const { getPagination, paginationMeta } = require('../utils/pagination');

const bookingFields = [
  { path: 'userId', select: 'name email role enrollmentNumber' },
  { path: 'busId', select: 'busNumber busName totalSeats busType status' },
  { path: 'routeId', select: 'routeName startingPoint destination stops' }
];

function isDuplicateKey(error) {
  return error && error.code === 11000;
}

async function populateBooking(booking) {
  return booking.populate(bookingFields);
}

const createBooking = asyncHandler(async (req, res) => {
  const bookingDate = parseBookingDate(req.body.bookingDate);
  const passenger = req.user.role === 'admin' && req.body.userId
    ? await User.findById(req.body.userId)
    : req.user;
  if (!passenger || passenger.isActive === false || passenger.role === 'admin') {
    throw new ApiError(400, 'Select an active student or faculty passenger.');
  }

  const [bus, route] = await Promise.all([
    Bus.findById(req.body.busId),
    Route.findById(req.body.routeId)
  ]);
  if (!bus || bus.status !== 'active') {
    throw new ApiError(404, 'The selected bus does not exist or is not active.');
  }
  parseBookingDate.assertDepartureNotPassed(req.body.bookingDate, bus.departureTime);
  if (!route || !route.assignedBuses.some((assignedBus) => assignedBus.equals(bus._id))) {
    throw new ApiError(400, 'The selected bus is not assigned to this route.');
  }
  const stop = route.stops.id(req.body.stopId);
  if (!stop || !stop.isActive) {
    throw new ApiError(400, 'The selected stop is not available on this route.');
  }
  if (!passenger.routeId || !passenger.stopId ||
    !passenger.routeId.equals(route._id) || !passenger.stopId.equals(stop._id)) {
    throw new ApiError(400, 'The passenger must be assigned to the selected route and pickup stop.');
  }

  const baseQuery = { userId: passenger.id, bookingDate, status: 'confirmed' };
  if (await Booking.exists(baseQuery)) {
    throw new ApiError(409, 'You already have a confirmed booking for this date.');
  }

  const requestedSeat = req.body.seatNumber;
  if (requestedSeat !== undefined &&
    (!Number.isInteger(requestedSeat) || requestedSeat < 1 || requestedSeat > bus.totalSeats)) {
    throw new ApiError(400, `seatNumber must be between 1 and ${bus.totalSeats}.`);
  }
  const seatsToTry = requestedSeat === undefined
    ? Array.from({ length: bus.totalSeats }, (_value, index) => index + 1)
    : [requestedSeat];
  for (const seatNumber of seatsToTry) {
    try {
      const booking = await Booking.create({
        ...baseQuery,
        busId: bus.id,
        routeId: route.id,
        stopId: stop.id,
        seatNumber
      });
      await populateBooking(booking);
      return res.status(201).json({ success: true, data: booking });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;

      if (await Booking.exists(baseQuery)) {
        throw new ApiError(409, 'This passenger already has a confirmed booking for this date.');
      }
      if (requestedSeat !== undefined) {
        throw new ApiError(409, `Seat ${requestedSeat} is no longer available.`);
      }
    }
  }

  throw new ApiError(409, 'This bus is full for the selected date.');
});

const listMyBookings = asyncHandler(async (req, res) => {
  const filter = { userId: req.user.id };
  const { page, limit, skip } = getPagination(req.query);
  const [bookings, total] = await Promise.all([
    Booking.find(filter).populate(bookingFields)
      .sort({ bookingDate: -1, createdAt: -1 }).skip(skip).limit(limit),
    Booking.countDocuments(filter)
  ]);
  res.json({
    success: true,
    data: bookings,
    meta: paginationMeta(page, limit, total)
  });
});

const listBookings = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.bookingDate) {
    filter.bookingDate = parseBookingDate.parseCalendarDate(req.query.bookingDate);
  }
  if (req.query.busId) filter.busId = req.query.busId;
  const { page, limit, skip } = getPagination(req.query);
  const [bookings, total] = await Promise.all([
    Booking.find(filter).populate(bookingFields)
      .sort({ bookingDate: -1, createdAt: -1 }).skip(skip).limit(limit),
    Booking.countDocuments(filter)
  ]);
  res.json({
    success: true,
    data: bookings,
    meta: paginationMeta(page, limit, total)
  });
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate(bookingFields);
  if (!booking) throw new ApiError(404, 'Booking not found.');
  const ownerId = booking.userId && booking.userId.id;
  if (req.user.role !== 'admin' && ownerId !== req.user.id) {
    throw new ApiError(403, 'You cannot view another user’s booking.');
  }
  res.json({ success: true, data: booking });
});

async function setBookingStatus(booking, status) {
  if (booking.status === status) return booking;
  if (status === 'confirmed') {
    const [bus, route] = await Promise.all([
      Bus.findById(booking.busId),
      Route.findById(booking.routeId)
    ]);
    if (!bus || bus.status !== 'active' || booking.seatNumber > bus.totalSeats) {
      throw new ApiError(409, 'This booking cannot be confirmed because its bus is unavailable.');
    }
    parseBookingDate.assertDepartureNotPassed(
      booking.bookingDate.toISOString().slice(0, 10),
      bus.departureTime
    );
    if (!route || !route.assignedBuses.some((id) => id.equals(bus._id))) {
      throw new ApiError(409, 'This booking cannot be confirmed because its route assignment changed.');
    }
    const stop = route.stops.id(booking.stopId);
    if (!stop || !stop.isActive) {
      throw new ApiError(409, 'This booking cannot be confirmed because its stop is unavailable.');
    }
  }

  booking.status = status;
  try {
    await booking.save();
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw new ApiError(409, 'The seat or user already has a confirmed booking for this date.');
    }
    throw error;
  }
  return booking;
}

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');
  if (req.user.role !== 'admin' && booking.userId.toString() !== req.user.id) {
    throw new ApiError(403, 'You cannot cancel another user’s booking.');
  }
  if (booking.status === 'cancelled') {
    throw new ApiError(409, 'This booking is already cancelled.');
  }
  if (booking.bookingDate < new Date(new Date().setUTCHours(0, 0, 0, 0))) {
    throw new ApiError(400, 'Past bookings cannot be cancelled.');
  }

  await setBookingStatus(booking, 'cancelled');
  await populateBooking(booking);
  res.json({ success: true, data: booking });
});

const updateBookingStatus = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found.');
  await setBookingStatus(booking, req.body.status);
  await populateBooking(booking);
  res.json({ success: true, data: booking });
});

module.exports = {
  createBooking, listMyBookings, listBookings, getBooking,
  cancelBooking, updateBookingStatus
};
