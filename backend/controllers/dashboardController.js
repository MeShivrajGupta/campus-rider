'use strict';

const Booking = require('../models/Booking');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const { User } = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');

const bookingFields = [
  { path: 'userId', select: 'name email role' },
  { path: 'busId', select: 'busNumber busName totalSeats busType departureTime driverName' },
  { path: 'routeId', select: 'routeName startingPoint destination' }
];

const adminSummary = asyncHandler(async (_req, res) => {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const nextThreeDays = new Date(today);
  nextThreeDays.setUTCDate(nextThreeDays.getUTCDate() + 3);
  const [students, faculty, buses, routes, bookingsToday, confirmedBookings,
    cancelledBookings, occupancy, latestBookings, dailyBookings,
    routeBookings, passengerMix] = await Promise.all([
    User.countDocuments({ role: 'student', isActive: { $ne: false } }),
    User.countDocuments({ role: 'faculty', isActive: { $ne: false } }),
    Bus.find().sort({ busNumber: 1 }),
    Route.find().populate('assignedBuses').sort({ routeName: 1 }),
    Booking.countDocuments({ bookingDate: today, status: 'confirmed' }),
    Booking.countDocuments({ status: 'confirmed' }),
    Booking.countDocuments({ status: 'cancelled' }),
    Booking.aggregate([
      { $match: { bookingDate: today, status: 'confirmed' } },
      { $group: { _id: '$busId', bookedSeats: { $sum: 1 } } }
    ]),
    Booking.find().populate(bookingFields).sort({ createdAt: -1 }).limit(8),
    Booking.aggregate([
      { $match: { status: 'confirmed', bookingDate: { $gte: today, $lt: nextThreeDays } } },
      { $group: { _id: '$bookingDate', count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $group: { _id: '$routeId', count: { $sum: 1 } } }
    ]),
    Booking.aggregate([
      { $match: { status: 'confirmed' } },
      { $lookup: { from: 'users', localField: 'userId', foreignField: '_id', as: 'passenger' } },
      { $unwind: '$passenger' },
      { $group: { _id: '$passenger.role', count: { $sum: 1 } } }
    ])
  ]);
  const totalSeats = buses.reduce((sum, bus) => sum + bus.totalSeats, 0);
  const bookedByBus = new Map(occupancy.map((item) => [String(item._id), item.bookedSeats]));
  const routeCounts = new Map(routeBookings.map((item) => [String(item._id), item.count]));
  const passengerCounts = Object.fromEntries(passengerMix.map((item) => [item._id, item.count]));
  const dayCounts = new Map(dailyBookings.map((item) => [
    item._id.toISOString().slice(0, 10), item.count
  ]));

  res.json({
    success: true,
    data: {
      stats: {
        students, faculty, buses: buses.length, routes: routes.length, bookingsToday,
        seatUtilization: totalSeats ? Math.round(bookingsToday / totalSeats * 100) : 0
      },
      confirmedBookings,
      cancelledBookings,
      totalSeats,
      buses: buses.map((bus) => ({
        ...bus.toJSON(),
        bookedSeatsToday: bookedByBus.get(bus.id) || 0
      })),
      routes: routes.map((route) => ({
        ...route.toJSON(),
        confirmedBookings: routeCounts.get(route.id) || 0
      })),
      latestBookings,
      nextThreeDays: Array.from({ length: 3 }, (_value, index) => {
        const date = new Date(today);
        date.setUTCDate(date.getUTCDate() + index);
        const key = date.toISOString().slice(0, 10);
        return { date: key, count: dayCounts.get(key) || 0 };
      }),
      passengerMix: {
        student: passengerCounts.student || 0,
        faculty: passengerCounts.faculty || 0
      }
    }
  });
});

module.exports = { adminSummary };
