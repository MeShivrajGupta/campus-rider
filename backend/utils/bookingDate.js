'use strict';

const ApiError = require('./ApiError');
const TIME_ZONE = 'Asia/Kolkata';
const DEPARTED_MESSAGE = 'This bus has already departed. Please select another date or bus.';
const DEPARTURE_TIME_MISSING_MESSAGE = 'Departure time is not configured for this bus. Please contact the transport office.';

function getIndiaDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes: Number(values.hour) * 60 + Number(values.minute)
  };
}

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

function parseBookingDate(value, now = new Date()) {
  const date = parseCalendarDate(value);
  if (value < getIndiaDateTime(now).date) {
    throw new ApiError(400, 'Bookings cannot be made for a past date.');
  }
  return date;
}

function assertDepartureNotPassed(value, departureTime, now = new Date()) {
  parseBookingDate(value, now);
  const current = getIndiaDateTime(now);
  if (value !== current.date) return;
  if (typeof departureTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(departureTime)) {
    throw new ApiError(400, DEPARTURE_TIME_MISSING_MESSAGE);
  }

  const [hours, minutes] = departureTime.split(':').map(Number);
  if (current.minutes >= hours * 60 + minutes) {
    throw new ApiError(400, DEPARTED_MESSAGE);
  }
}

parseBookingDate.parseCalendarDate = parseCalendarDate;
parseBookingDate.getIndiaDateTime = getIndiaDateTime;
parseBookingDate.assertDepartureNotPassed = assertDepartureNotPassed;

module.exports = parseBookingDate;
