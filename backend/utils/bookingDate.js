'use strict';

const ApiError = require('./ApiError');

function parseCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, 'bookingDate must use the YYYY-MM-DD format.');
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, 'bookingDate is not a valid calendar date.');
  }

  return date;
}

function parseBookingDate(value) {
  const date = parseCalendarDate(value);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (date < today) {
    throw new ApiError(400, 'Bookings cannot be made for a past date.');
  }
  return date;
}

parseBookingDate.parseCalendarDate = parseCalendarDate;

module.exports = parseBookingDate;
