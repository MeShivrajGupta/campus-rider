'use strict';

const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, _res, next) => {
  const authorization = req.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) {
    throw new ApiError(401, 'Authentication is required.');
  }

  let payload;
  try {
    payload = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
  } catch (_error) {
    throw new ApiError(401, 'The access token is invalid or expired.');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.isActive === false) {
    throw new ApiError(401, 'The account for this access token no longer exists.');
  }
  req.user = user;
  next();
});

function authorize(...roles) {
  return function roleGuard(req, _res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action.'));
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
