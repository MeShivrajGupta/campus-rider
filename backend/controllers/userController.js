'use strict';

const { User } = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, paginationMeta } = require('../utils/pagination');

const listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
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

module.exports = { listUsers };
