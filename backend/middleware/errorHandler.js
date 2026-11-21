'use strict';

const ApiError = require('../utils/ApiError');

function notFound(req, _res, next) {
  next(new ApiError(404, `Endpoint not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(error, _req, res, _next) {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'An unexpected error occurred.';

  if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Request body contains invalid JSON.';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body exceeds the allowed size.';
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(error.errors).map((item) => item.message).join(', ');
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = 'A supplied identifier or value is invalid.';
  } else if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with one of these unique values already exists.';
  } else if (!error.statusCode) {
    console.error(error);
  }

  const response = { success: false, message };
  if (process.env.NODE_ENV === 'development' && error.stack) {
    response.stack = error.stack;
  }
  res.status(statusCode).json(response);
}

module.exports = { notFound, errorHandler };
