# CampusRide API

This folder contains the Express/MongoDB backend. Run commands from `backend/`.

## Setup

1. Install Node.js 18.11 or newer and start MongoDB locally, or obtain a MongoDB connection URI.
2. Run `npm install`.
3. Copy `.env.example` to `.env`. Set `MONGODB_URI`, a random `JWT_SECRET` of at least 32 characters, and the React app's origin(s) in `CORS_ORIGINS`.
4. Keep an existing administrator account, or set a unique `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (at least 12 characters) in `.env` and run `npm run seed:admin` only when provisioning a new administrator. Admins cannot be created through public registration.
5. Run `npm run dev` for development or `npm start` for production. The API listens on port 5000 by default; `GET /api/health` checks availability.

The server waits for MongoDB and creates required indexes before listening. The unique, partial booking indexes are essential: MongoDB atomically prevents a confirmed user from holding multiple seats on the same day and two users from holding the same bus seat/date. Seat allocation retries the next seat after a concurrent collision. This design does not rely on transactions and works with a standalone MongoDB instance. Booking dates are checked using `Asia/Kolkata`: past dates are rejected, future dates are allowed, and a same-day booking is accepted only before the bus's configured departure time. Same-day bookings are rejected when a bus has no valid departure time configured.

## Files and responsibilities

- `server.js`: loads configuration, applies HTTP security/CORS/rate limits, mounts routes, initializes indexes, and starts the server.
- `config/db.js`: MongoDB connection setup.
- `models/`: Mongoose schemas, password hashing, route stops, and booking uniqueness rules.
- `routes/`: endpoint declarations and `express-validator` input rules.
- `controllers/`: authentication, bus/route/stop/user management, and booking logic.
- `middleware/`: JWT authentication, role checks, validation responses, and centralized errors.
- `utils/`: async error forwarding, API errors, and strict UTC booking-date parsing.
- `scripts/seedAdmin.js`: provisions the first administrator from environment variables without opening public admin registration.
- `.env.example`, `.gitignore`, `package.json`: configuration template, ignored local files, and dependency/command definitions.

## API conventions

Successful responses use `{ "success": true, "data": ... }`; errors use `{ "success": false, "message": "..." }`. Registration/login return `{ data: { user, token } }`. Send the JWT as `Authorization: Bearer <token>`. Passwords are excluded from user responses. Dates use `YYYY-MM-DD` and are stored as UTC midnight. Roles are `student`, `faculty`, and `admin`; only admins can create admins, buses, routes, or stops.

### Endpoints

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public (student/faculty) | Create an account |
| POST | `/api/auth/login` | Public | Sign in |
| GET/PATCH | `/api/auth/profile` | Authenticated | Read/update current user profile; password updates require current and new passwords |
| GET | `/api/buses`, `/api/buses/:id` | Public | Browse buses |
| GET | `/api/buses/:id/availability?bookingDate=YYYY-MM-DD` | Public | Check free seat numbers for an active bus |
| POST/PUT/DELETE | `/api/buses`, `/api/buses/:id` | Admin | Manage buses, including driver and departure details |
| GET | `/api/routes`, `/api/routes/:id` | Public | Browse routes |
| POST/PUT/DELETE | `/api/routes`, `/api/routes/:id` | Admin | Manage routes and assignments |
| GET | `/api/routes/:id/stops` | Public | List stops |
| POST | `/api/routes/:id/stops` | Admin | Add a stop |
| PUT/DELETE | `/api/routes/:id/stops/:stopId` | Admin | Update/deactivate/delete a stop |
| POST | `/api/bookings` | Student/faculty; admin may specify `userId` | Book one available seat; optional `seatNumber` reserves the selected seat |
| GET | `/api/bookings/my-bookings` | Authenticated | Paginated booking history for current user |
| GET | `/api/bookings` | Admin | Paginated booking list; optional `status`, `bookingDate`, `busId` filters |
| GET | `/api/bookings/:id` | Owner or admin | View a booking |
| PUT | `/api/bookings/:id/cancel` | Owner or admin | Cancel a booking and free its seat |
| PATCH | `/api/bookings/:id/status` | Admin | Set status to `confirmed` or `cancelled` |
| GET | `/api/users?role=student` | Admin | Paginated user list, optionally filtered by role and active status |
| POST/PUT | `/api/users`, `/api/users/:id` | Admin | Create/update student or faculty accounts and route/stop assignment |
| PATCH | `/api/users/:id/status` | Admin | Deactivate/reactivate an account without deleting its records |
| GET | `/api/dashboard/admin` | Admin | Database-backed dashboard statistics and report aggregates |

Bus/route deletion is blocked when historical bookings or route/passenger assignments still refer to that record. Stops with booking history or passenger assignments should be deactivated rather than deleted. Passenger deactivation preserves their bookings. A cancelled booking no longer occupies its seat or the passenger's daily booking slot. MongoDB unique partial indexes enforce both one confirmed booking per passenger/date and one confirmed booking per bus/seat/date, including concurrent requests.

## Postman examples

Set `baseUrl` to `http://localhost:5000` and save the token from login as `token`.

Register a student:

```http
POST {{baseUrl}}/api/auth/register
Content-Type: application/json

{
  "name": "Ravi Kumar",
  "email": "ravi@college.edu",
  "password": "a-unique-password-123",
  "role": "student",
  "enrollmentNumber": "CS-2026-001",
  "department": "Computer Science",
  "phone": "+1-555-0100"
}
```

Login:

```http
POST {{baseUrl}}/api/auth/login
Content-Type: application/json

{ "email": "ravi@college.edu", "password": "a-unique-password-123" }
```

Create a bus as an administrator:

```http
POST {{baseUrl}}/api/buses
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{ "busNumber": "BUS-01", "busName": "North Campus", "totalSeats": 40, "busType": "AC", "departureTime": "07:30" }
```

Create a route, using the created bus `_id`:

```http
POST {{baseUrl}}/api/routes
Authorization: Bearer {{adminToken}}
Content-Type: application/json

{
  "routeName": "North Line",
  "startingPoint": "North Gate",
  "destination": "Main Campus",
  "assignedBuses": ["BUS_MONGODB_ID"],
  "stops": [
    { "name": "North Gate", "order": 0 },
    { "name": "Library", "order": 1 }
  ]
}
```

Check bus seat availability:

```http
GET {{baseUrl}}/api/buses/BUS_MONGODB_ID/availability?bookingDate=2026-12-01
```

Book a specific seat for a passenger assigned to the selected route and stop. Use the route stop subdocument `_id` returned in the route response:

```http
POST {{baseUrl}}/api/bookings
Authorization: Bearer {{token}}
Content-Type: application/json

{
  "busId": "BUS_MONGODB_ID",
  "routeId": "ROUTE_MONGODB_ID",
  "stopId": "STOP_MONGODB_ID",
  "bookingDate": "2026-12-01",
  "seatNumber": 7
}
```

Student and faculty password changes use `PATCH /api/auth/profile` with the current password and a new password of at least 12 characters. Admin passenger changes use the protected `/api/users` endpoints; assigning a passenger requires both a valid route ObjectId and an active stop ObjectId belonging to that route.

Inspect history and cancel:

```http
GET {{baseUrl}}/api/bookings/my-bookings
Authorization: Bearer {{token}}

PUT {{baseUrl}}/api/bookings/BOOKING_MONGODB_ID/cancel
Authorization: Bearer {{token}}
```

Bus, route, stop, and booking identifiers are MongoDB ObjectIds. Use the current Asia/Kolkata date or a future date for `bookingDate`; on the current date, submit before `departureTime` in 24-hour `HH:mm` format.

Paginated user and booking lists accept `page` (default `1`) and `limit` (default `20`, maximum `100`) and return pagination details in `meta`.

## Vanilla JavaScript integration

Serve `frontend/` on port 5500 and include `http://localhost:5500` in `CORS_ORIGINS`. The current frontend uses `http://localhost:5000/api`. Keep only the returned JWT in browser storage, attach it to protected requests, and load application records from the API:

```js
const response = await fetch('http://localhost:5000/api/bookings/my-bookings', {
  headers: { Authorization: `Bearer ${localStorage.getItem('cbms_api_token')}` }
});
const result = await response.json();
if (!response.ok) throw new Error(result.message || 'Request failed');
const bookings = result.data;
```

Never put passwords, password hashes, or MongoDB/JWT secrets in frontend storage or code. For production, serve the frontend over HTTPS and use a strong private JWT secret and a restricted CORS origin list.
