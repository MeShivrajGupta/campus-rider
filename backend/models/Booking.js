'use strict';

const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  busId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Bus',
    required: true
  },
  routeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Route',
    required: true
  },
  stopId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  bookingDate: {
    type: Date,
    required: true
  },
  seatNumber: {
    type: Number,
    required: true,
    min: 1
  },
  status: {
    type: String,
    enum: ['confirmed', 'cancelled'],
    default: 'confirmed'
  }
}, { timestamps: true });

bookingSchema.index(
  { userId: 1, bookingDate: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' } }
);
bookingSchema.index(
  { busId: 1, bookingDate: 1, seatNumber: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' } }
);
bookingSchema.index({ bookingDate: 1, status: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
