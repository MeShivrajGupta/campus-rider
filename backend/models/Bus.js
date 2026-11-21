'use strict';

const mongoose = require('mongoose');

const busSchema = new mongoose.Schema({
  busNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true,
    maxlength: 30
  },
  busName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  totalSeats: {
    type: Number,
    required: true,
    min: 1,
    max: 300,
    validate: Number.isInteger
  },
  busType: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'maintenance'],
    default: 'active'
  }
}, { timestamps: true });

module.exports = mongoose.model('Bus', busSchema);
