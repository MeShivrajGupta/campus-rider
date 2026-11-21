'use strict';

const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  address: {
    type: String,
    trim: true,
    maxlength: 250
  },
  order: {
    type: Number,
    required: true,
    min: 0,
    validate: Number.isInteger
  },
  isActive: {
    type: Boolean,
    default: true
  }
});

const routeSchema = new mongoose.Schema({
  routeName: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    maxlength: 100
  },
  startingPoint: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150
  },
  destination: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150
  },
  stops: {
    type: [stopSchema],
    default: []
  },
  assignedBuses: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Bus'
  }]
}, { timestamps: true });

module.exports = mongoose.model('Route', routeSchema);
