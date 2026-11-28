'use strict';

require('dotenv').config();

const mongoose = require('mongoose');
const { User } = require('../models/User');

async function resetAdmin() {
    await mongoose.connect(process.env.MONGODB_URI);

    const admin = await User.findOne({
        email: 'admin@college.edu',
        role: 'admin'
    });

    if (!admin) {
        throw new Error('Admin account not found.');
    }

    const password = process.env.RESET_ADMIN_PASSWORD;

    if (!password || password.length < 12) {
        throw new Error('Password must be at least 12 characters.');
    }

    admin.password = password;
    await admin.save();

    console.log('Admin password reset successfully!');
}

resetAdmin()
    .catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });