'use strict';

const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const parseBookingDate = require('../utils/bookingDate');

const listBuses = asyncHandler(async (_req, res) => {
  const buses = await Bus.find().sort({ busNumber: 1 });
  res.json({ success: true, data: buses });
});

const getBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');
  res.json({ success: true, data: bus });
});

const getAvailability = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus || bus.status !== 'active') {
    throw new ApiError(404, 'The selected bus does not exist or is not active.');
  }

  const bookingDate = parseBookingDate(req.query.bookingDate);
  const bookings = await Booking.find({
    busId: bus.id,
    bookingDate,
    status: 'confirmed'
  }).select('seatNumber');
  const bookedSeatNumbers = bookings.map((booking) => booking.seatNumber);
  const bookedSeats = new Set(bookedSeatNumbers);
  const availableSeatNumbers = [];
  for (let seatNumber = 1; seatNumber <= bus.totalSeats; seatNumber += 1) {
    if (!bookedSeats.has(seatNumber)) availableSeatNumbers.push(seatNumber);
  }

  res.json({
    success: true,
    data: {
      busId: bus.id,
      bookingDate: bookingDate.toISOString().slice(0, 10),
      totalSeats: bus.totalSeats,
      bookedSeats: bookedSeatNumbers.length,
      availableSeats: availableSeatNumbers.length,
      availableSeatNumbers
    }
  });
});

const createBus = asyncHandler(async (req, res) => {
  const { busNumber, busName, totalSeats, busType, departureTime, driverName, status } = req.body;
  const bus = await Bus.create({
    busNumber, busName, totalSeats, busType, departureTime, driverName, status
  });
  res.status(201).json({ success: true, data: bus });
});

const updateBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');

  const { busNumber, busName, totalSeats, busType, departureTime, driverName, status } = req.body;
  if (totalSeats !== undefined && totalSeats !== bus.totalSeats) {
    const activeBookings = await Booking.find({ busId: bus.id, status: 'confirmed' })
      .select('seatNumber');
    if (activeBookings.some((booking) => booking.seatNumber > totalSeats)) {
      throw new ApiError(409, 'Capacity cannot be reduced below an assigned seat number.');
    }
  }

  if (busNumber !== undefined) bus.busNumber = busNumber;
  if (busName !== undefined) bus.busName = busName;
  if (totalSeats !== undefined) bus.totalSeats = totalSeats;
  if (busType !== undefined) bus.busType = busType;
  if (departureTime !== undefined) bus.departureTime = departureTime;
  if (driverName !== undefined) bus.driverName = driverName;
  if (status !== undefined) bus.status = status;
  await bus.save();
  res.json({ success: true, data: bus });
});

const deleteBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new ApiError(404, 'Bus not found.');

  const [routeReference, bookingReference] = await Promise.all([
    Route.exists({ assignedBuses: bus.id }),
    Booking.exists({ busId: bus.id })
  ]);
  if (routeReference || bookingReference) {
    throw new ApiError(409, 'Remove this bus from routes and booking history before deleting it.');
  }

  await bus.deleteOne();
  res.status(204).send();
});

module.exports = {
  listBuses, getBus, getAvailability, createBus, updateBus, deleteBus
};
