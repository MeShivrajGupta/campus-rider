'use strict';

const mongoose = require('mongoose');
const { User } = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, paginationMeta } = require('../utils/pagination');
const validateAssignment = require('../utils/userAssignment');

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  if (req.query.isActive === 'true') filter.isActive = { $ne: false };
  if (req.query.isActive === 'false') filter.isActive = false;
  const { page, limit, skip } = getPagination(req.query);
  const [users, total] = await Promise.all([
    User.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);
  res.json({
    success: true,
    data: users,
    meta: paginationMeta(page, limit, total)
  });
});

const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, enrollmentNumber, role, department, phone, routeId, stopId } = req.body;
  if (!['student', 'faculty'].includes(role)) {
    throw new ApiError(400, 'Only student and faculty accounts can be managed here.');
  }
  const assignment = await validateAssignment(routeId, stopId);
  const user = await User.create({
    name, email, password, enrollmentNumber: role === 'student' ? enrollmentNumber : undefined,
    role, department, phone, ...assignment
  });
  res.status(201).json({ success: true, data: user });
});

const updateUser = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'User identifier is invalid.');
  const user = await User.findById(req.params.id);
  if (!user || user.role === 'admin') throw new ApiError(404, 'Student or faculty record not found.');

  const { name, email, password, enrollmentNumber, department, phone, routeId, stopId } = req.body;
  if (routeId !== undefined || stopId !== undefined) {
    const assignment = await validateAssignment(
      routeId === undefined ? user.routeId : routeId,
      stopId === undefined ? user.stopId : stopId
    );
    user.routeId = assignment.routeId;
    user.stopId = assignment.stopId;
  }
  if (name !== undefined) user.name = name;
  if (email !== undefined) user.email = email;
  if (password !== undefined) user.password = password;
  if (enrollmentNumber !== undefined && user.role === 'student') user.enrollmentNumber = enrollmentNumber;
  if (department !== undefined) user.department = department;
  if (phone !== undefined) user.phone = phone;
  await user.save();
  res.json({ success: true, data: user });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(400, 'User identifier is invalid.');
  const user = await User.findById(req.params.id);
  if (!user || user.role === 'admin') throw new ApiError(404, 'Student or faculty record not found.');
  user.isActive = req.body.isActive;
  await user.save();
  res.json({ success: true, data: user });
});

module.exports = { listUsers, createUser, updateUser, updateUserStatus };
