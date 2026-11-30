
'use strict';

require('dotenv').config();

const mongoose = require('mongoose');
const { User } = require('../models/User');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const Booking = require('../models/Booking');

const PASSWORD = process.env.DEMO_PASSWORD;

const routePlans = [
  {
    city: 'Khargone',
    buses: 3,
    students: 90,
    faculty: 9,
    stops: ['Bus Stand', 'Sanawad Road', 'Jetapur'],
    time: '07:30'
  },
  {
    city: 'Kasrawad',
    buses: 2,
    students: 60,
    faculty: 6,
    stops: ['Bus Stand', 'Main Market', 'College Road'],
    time: '07:40'
  },
  {
    city: 'Sanawad',
    buses: 2,
    students: 60,
    faculty: 6,
    stops: ['Bus Stand', 'Main Square', 'Borawan Road'],
    time: '07:30'
  },
  {
    city: 'Barwani',
    buses: 2,
    students: 60,
    faculty: 6,
    stops: ['Bus Stand', 'Rajghat Road', 'Main Square'],
    time: '06:30'
  },
  {
    city: 'Bikangaon',
    buses: 1,
    students: 30,
    faculty: 3,
    stops: ['Bus Stand', 'Main Market'],
    time: '07:15'
  }
];

const firstNames = [
  'Aarav', 'Vivaan', 'Aditya', 'Rahul',
  'Rohan', 'Ankit', 'Yash', 'Harsh',
  'Priya', 'Anjali', 'Sneha', 'Neha',
  'Kavya', 'Riya', 'Ishita', 'Pooja',
  'Dev', 'Arjun', 'Naman', 'Kunal'
];

const lastNames = [
  'Sharma', 'Gupta', 'Patel', 'Verma',
  'Joshi', 'Soni', 'Yadav', 'Chouhan',
  'Jain', 'Prajapati', 'Parmar', 'Rathore',
  'Solanki', 'Mishra', 'Mahajan'
];

const departments = [
  'CSE', 'CSE', 'ME', 'CE', 'EE'
];

function getName(index) {
  return firstNames[index % firstNames.length]
    + ' '
    + lastNames[
      Math.floor(index / firstNames.length)
      % lastNames.length
    ];
}

async function seed() {

  if (!process.env.MONGODB_URI?.startsWith('mongodb+srv://')) {
    throw new Error('MongoDB Atlas URI required.');
  }

  if (!PASSWORD || PASSWORD.length < 12) {
    throw new Error('DEMO_PASSWORD must have 12 characters.');
  }

  await mongoose.connect(process.env.MONGODB_URI);

  console.log('MongoDB Atlas connected');
  console.log('Database:', mongoose.connection.name);

  if (mongoose.connection.name !== 'campusride') {
    throw new Error('Expected campusride database.');
  }

  await Promise.all([
    User.init(),
    Bus.init(),
    Route.init(),
    Booking.init()
  ]);

  let studentCount = 0;
  let facultyCount = 0;
  let busCount = 0;
  let bookingCount = 0;

  const bookingDate = new Date(
    process.env.DEMO_BOOKING_DATE + 'T00:00:00.000Z'
  );

  if (Number.isNaN(bookingDate.getTime())) {
    throw new Error('Set DEMO_BOOKING_DATE first.');
  }

  for (const plan of routePlans) {

    const buses = [];

    // Create buses
    for (let i = 0; i < plan.buses; i++) {

      busCount++;

      const busNumber =
        `DEMO-BUS-${String(busCount).padStart(3, '0')}`;

      let bus = await Bus.findOne({ busNumber });

      if (!bus) {
        bus = await Bus.create({
          busNumber,
          busName: `JIT Demo ${busCount}`,
          totalSeats: 40,
          busType: 'Non-AC',
          departureTime: plan.time,
          driverName: getName(busCount),
          status: 'active'
        });
      }

      buses.push(bus);
    }

    // Create route and embedded stops
    const routeName = `${plan.city} - College (Demo)`;

    let route = await Route.findOne({ routeName });

    if (!route) {
      route = await Route.create({
        routeName,
        startingPoint: plan.city,
        destination: 'JIT College, Borawan',
        stops: plan.stops.map((name, index) => ({
          name: `${plan.city} ${name}`,
          address: `${plan.city}, Madhya Pradesh`,
          order: index + 1,
          isActive: true
        })),
        assignedBuses: buses.map(bus => bus._id)
      });
    }

    const routeUsers = [];

    // Create students
    for (let i = 0; i < plan.students; i++) {

      studentCount++;

      const number =
        String(studentCount).padStart(3, '0');

      const email = `student${number}@campusride.example`;

      let user = await User.findOne({ email });

      if (!user) {
        user = await User.create({
          name: getName(studentCount - 1),
          email,
          password: PASSWORD,
          enrollmentNumber: `DEMO2026${number}`,
          role: 'student',
          department:
            departments[(studentCount - 1) % departments.length],
          routeId: route._id,
          stopId: route.stops[i % route.stops.length]._id,
          isActive: true
        });
      }

      routeUsers.push(user);
    }

    // Create faculty
    for (let i = 0; i < plan.faculty; i++) {

      facultyCount++;

      const number =
        String(facultyCount).padStart(3, '0');

      const email = `faculty${number}@campusride.example`;

      let user = await User.findOne({ email });

      if (!user) {
        user = await User.create({
          name: getName(facultyCount + 100),
          email,
          password: PASSWORD,
          role: 'faculty',
          department:
            departments[(facultyCount - 1) % departments.length],
          routeId: route._id,
          stopId: route.stops[i % route.stops.length]._id,
          isActive: true
        });
      }

      // Include faculty in sample bookings
      routeUsers.unshift(user);
    }

    // Create 20 bookings per bus
    const routeBookingCount = plan.buses * 20;

    for (let i = 0; i < routeBookingCount; i++) {

      const user = routeUsers[i];
      const bus = buses[i % buses.length];

      const seatNumber =
        Math.floor(i / buses.length) + 1;

      const existing = await Booking.findOne({
        userId: user._id,
        bookingDate
      });

      if (!existing) {

        const occupied = await Booking.exists({
          busId: bus._id,
          bookingDate,
          seatNumber,
          status: 'confirmed'
        });

        if (occupied) {
          console.log('Occupied seat skipped:', seatNumber);
          continue;
        }

        await Booking.create({
          userId: user._id,
          busId: bus._id,
          routeId: route._id,
          stopId: user.stopId,
          bookingDate,
          seatNumber,
          status: i % 10 === 0
            ? 'cancelled'
            : 'confirmed'
        });
      }

      bookingCount++;
    }

    console.log(`${plan.city} route completed`);
  }

  console.log('\n===== DEMO DATA SUMMARY =====');
  console.log('Students:', studentCount);
  console.log('Faculty:', facultyCount);
  console.log('Buses:', busCount);
  console.log('Routes:', routePlans.length);
  console.log('Bookings processed:', bookingCount);
  console.log('Demo seeding completed!');
}

seed()
  .catch(error => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
