'use strict';

const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function createToken(user) {
  return jwt.sign(
    { sub: user.id },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
}

const register = asyncHandler(async (req, res) => {
  const { name, email, password, enrollmentNumber, role, department, phone, routeId, stopId } = req.body;
  const selectedRole = role || 'student';
  if (selectedRole === 'admin') {
    throw new ApiError(403, 'Admin accounts must be provisioned by a system operator.');
  }

  const user = await User.create({
    name,
    email,
    password,
    enrollmentNumber: selectedRole === 'student' ? enrollmentNumber : undefined,
    role: selectedRole,
    department,
    phone,
    routeId,
    stopId
  });
  res.status(201).json({
    success: true,
    data: { user, token: createToken(user) }
  });
});

const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email).toLowerCase();
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await user.comparePassword(req.body.password))) {
    throw new ApiError(401, 'Email or password is incorrect.');
  }

  res.json({
    success: true,
    data: { user, token: createToken(user) }
  });
});

const profile = asyncHandler(async (req, res) => {
  res.json({ success: true, data: req.user });
});

module.exports = { register, login, profile };
