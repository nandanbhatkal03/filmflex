# 🎬 FlimFlex – Real-Time Movie Ticket Booking System

FlimFlex is a full-stack **real-time movie ticket booking platform** built using the **MERN stack**. It provides users with a seamless movie discovery and ticket-booking experience, including interactive seat selection, real-time seat availability, temporary seat locking, online payments, booking history, and automated notifications.

The platform also provides an **admin dashboard** for managing movies, theaters, screens, showtimes, bookings, and analytics.

---

## 📌 Project Overview

FlimFlex is designed to simulate a modern online movie ticket booking platform.

### User Workflow

```text
Browse Movies
     ↓
Search / Filter Movies
     ↓
View Movie Details
     ↓
Select Theater
     ↓
Select Date & Showtime
     ↓
Select Seats
     ↓
Select Ticket Types
     ↓
Review Booking
     ↓
5-Minute Seat Lock
     ↓
Razorpay Payment
     ↓
Payment Verification
     ↓
Booking Confirmation
     ↓
Email / SMS Notification
```

### Admin Workflow

```text
Admin Login
     ↓
Admin Dashboard
     ├── Manage Movies
     ├── Manage Theaters
     ├── Manage Screens
     ├── Manage Showtimes
     ├── Manage Bookings
     └── View Analytics
```

---

# ✨ Features

## 👤 User Features

- User registration and login
- JWT-based authentication
- Secure password hashing
- Forgot password functionality
- Reset password functionality
- User profile management
- Browse movies
- Search movies by title
- Filter movies by:
  - Genre
  - Location
  - Date
  - Release date
  - Popularity
- View movie details
- Movie poster
- Movie synopsis
- Cast and crew information
- Movie trailer / short clips
- Theater listing
- Showtime listing
- Date and time selection
- Interactive seat-map UI
- Different ticket types:
  - Regular
  - Premium
  - Child
- Real-time seat availability
- 5-minute temporary seat locking
- Automatic seat release after timeout
- Real-time total price calculation
- Razorpay payment integration
- Payment success/failure handling
- Booking confirmation
- Booking history
- Profile management
- Email confirmation using Nodemailer
- SMS confirmation using Twilio

---

# 🛠️ Admin Features

- Admin authentication
- Dashboard overview
- Movie CRUD operations
- Theater CRUD operations
- Screen management
- Showtime CRUD operations
- Booking management
- Revenue statistics
- Booking statistics
- Popular movie statistics
- Chart-based analytics
- Admin-only protected routes

---

# ⚡ Real-Time Seat Booking

FlimFlex uses **Socket.io** to synchronize seat availability between users in real time.

When a user selects a seat:

```text
Available
    │
    ▼
User selects seat
    │
    ▼
Seat validation
    │
    ▼
Seat temporarily locked
    │
    ├───────────────┐
    │               │
    ▼               ▼
Payment Success   Payment Failure / Timeout
    │               │
    ▼               ▼
  Booked          Released
    │               │
    └───────┬───────┘
            ▼
     Socket.io Update
            │
            ▼
     Other users see
     updated seat state
```

### Seat States

```text
available
held
booked
```

### Temporary Hold

A selected seat is held for **5 minutes** while the user completes checkout.

If payment is completed successfully:

```text
held → booked
```

If payment fails or the hold expires:

```text
held → available
```

---

# 🏗️ System Architecture

```text
                         ┌───────────────────┐
                         │       Users       │
                         └─────────┬─────────┘
                                   │
                                   ▼
                    ┌──────────────────────────┐
                    │      React Frontend      │
                    │      Vite + JavaScript   │
                    │      Material UI + CSS   │
                    └────────────┬─────────────┘
                                 │
                    ┌────────────┴────────────┐
                    │                         │
                    ▼                         ▼
              REST API                  Socket.io
                    │                         │
                    └────────────┬────────────┘
                                 ▼
                    ┌──────────────────────────┐
                    │      Express Server      │
                    │         Node.js          │
                    └────────────┬─────────────┘
                                 │
              ┌──────────────────┼──────────────────┐
              │                  │                  │
              ▼                  ▼                  ▼
          MongoDB             Razorpay         Notifications
                                                   │
                                             ┌─────┴─────┐
                                             ▼           ▼
                                         Nodemailer    Twilio
```

---

# 🧰 Technology Stack

## Frontend

| Technology | Purpose |
|---|---|
| React.js | User interface |
| Vite | Frontend development/build tool |
| JavaScript | Programming language |
| Material UI | UI components |
| CSS | Responsive styling |
| React Router | Client-side routing |
| Axios | API communication |
| Socket.io Client | Real-time seat updates |
| Chart.js | Admin analytics |

## Backend

| Technology | Purpose |
|---|---|
| Node.js | Runtime environment |
| Express.js | REST API framework |
| MongoDB | Database |
| Mongoose | MongoDB ODM |
| JWT | Authentication |
| bcrypt | Password hashing |
| Socket.io | Real-time communication |
| Razorpay | Online payments |
| Nodemailer | Email notifications |
| Twilio | SMS notifications |

## Development Tools

- Git
- GitHub
- VS Code
- Postman
- MongoDB Compass

---

# 📂 Project Structure

```text
FlimFlex/
│
├── frontend/
│   │
│   ├── public/
│   │
│   ├── src/
│   │   ├── assets/
│   │   │
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Footer.jsx
│   │   │   ├── MovieCard.jsx
│   │   │   ├── MovieGrid.jsx
│   │   │   ├── SeatMap.jsx
│   │   │   ├── ShowtimeCard.jsx
│   │   │   ├── TicketTypeSelector.jsx
│   │   │   └── ProtectedRoute.jsx
│   │   │
│   │   ├── pages/
│   │   │   ├── Home.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── ForgotPassword.jsx
│   │   │   ├── ResetPassword.jsx
│   │   │   ├── MovieDetails.jsx
│   │   │   ├── Showtimes.jsx
│   │   │   ├── SeatSelection.jsx
│   │   │   ├── Checkout.jsx
│   │   │   ├── BookingConfirmation.jsx
│   │   │   ├── Profile.jsx
│   │   │   └── BookingHistory.jsx
│   │   │
│   │   ├── admin/
│   │   │   ├── AdminDashboard.jsx
│   │   │   ├── ManageMovies.jsx
│   │   │   ├── ManageTheaters.jsx
│   │   │   ├── ManageShowtimes.jsx
│   │   │   ├── ManageBookings.jsx
│   │   │   └── Analytics.jsx
│   │   │
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   ├── authService.js
│   │   │   ├── movieService.js
│   │   │   ├── bookingService.js
│   │   │   └── paymentService.js
│   │   │
│   │   ├── context/
│   │   │   ├── AuthContext.jsx
│   │   │   └── BookingContext.jsx
│   │   │
│   │   ├── hooks/
│   │   │   └── useSocket.js
│   │   │
│   │   ├── utils/
│   │   │   ├── formatCurrency.js
│   │   │   └── constants.js
│   │   │
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   │
│   ├── .env
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   │
│   ├── config/
│   │   ├── db.js
│   │   └── razorpay.js
│   │
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── userController.js
│   │   ├── movieController.js
│   │   ├── theaterController.js
│   │   ├── showtimeController.js
│   │   ├── seatController.js
│   │   ├── bookingController.js
│   │   ├── paymentController.js
│   │   └── adminController.js
│   │
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   ├── adminMiddleware.js
│   │   ├── errorHandler.js
│   │   └── notFound.js
│   │
│   ├── models/
│   │   ├── User.js
│   │   ├── Movie.js
│   │   ├── Theater.js
│   │   ├── Screen.js
│   │   ├── Showtime.js
│   │   ├── Seat.js
│   │   └── Booking.js
│   │
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── userRoutes.js
│   │   ├── movieRoutes.js
│   │   ├── theaterRoutes.js
│   │   ├── showtimeRoutes.js
│   │   ├── seatRoutes.js
│   │   ├── bookingRoutes.js
│   │   ├── paymentRoutes.js
│   │   └── adminRoutes.js
│   │
│   ├── services/
│   │   ├── emailService.js
│   │   ├── smsService.js
│   │   ├── paymentService.js
│   │   └── seatLockService.js
│   │
│   ├── sockets/
│   │   └── seatSocket.js
│   │
│   ├── utils/
│   │   ├── generateToken.js
│   │   ├── generateBookingId.js
│   │   └── validators.js
│   │
│   ├── app.js
│   ├── server.js
│   ├── .env
│   ├── package.json
│   └── README.md
│
└── README.md
```

---

# 🗄️ Database Design

FlimFlex uses MongoDB with Mongoose.

## Collections

```text
Users
Movies
Theaters
Screens
Showtimes
Seats
Bookings
```

---

## 👤 User Schema

```text
User
│
├── name
├── email
├── password
├── phone
├── role
├── profileImage
├── createdAt
└── updatedAt
```

Possible roles:

```text
user
admin
```

---

## 🎬 Movie Schema

```text
Movie
│
├── title
├── description
├── genre
├── language
├── duration
├── releaseDate
├── poster
├── trailerUrl
├── cast
├── crew
├── rating
├── popularity
├── status
├── createdAt
└── updatedAt
```

---

## 🏢 Theater Schema

```text
Theater
│
├── name
├── location
├── address
├── city
├── screens
├── facilities
├── createdAt
└── updatedAt
```

---

## 🖥️ Screen Schema

```text
Screen
│
├── theater
├── name
├── capacity
├── rows
├── columns
└── seatConfiguration
```

---

## 🕐 Showtime Schema

```text
Showtime
│
├── movie
├── theater
├── screen
├── date
├── startTime
├── endTime
├── ticketPrices
└── status
```

---

## 💺 Seat Schema

Seats are associated with a particular showtime.

```text
Seat
│
├── showtime
├── seatNumber
├── row
├── column
├── seatType
├── status
├── heldBy
├── holdExpiresAt
└── bookingId
```

### Seat Types

```text
regular
premium
child
```

### Seat Status

```text
available
held
booked
```

---

## 🎟️ Booking Schema

```text
Booking
│
├── bookingId
├── user
├── showtime
├── movie
├── theater
├── seats
├── ticketTypes
├── totalAmount
├── paymentId
├── paymentStatus
├── bookingStatus
├── bookedAt
└── createdAt
```

---

# 🔐 Authentication

FlimFlex uses JWT-based authentication.

## Registration Flow

```text
User
 ↓
Register Form
 ↓
Validate Input
 ↓
Check Existing Email
 ↓
Hash Password
 ↓
Save User
 ↓
Generate JWT
 ↓
Login / Redirect
```

## Login Flow

```text
Email + Password
        ↓
Validate Credentials
        ↓
Compare Password
        ↓
Generate JWT
        ↓
Return Token
        ↓
Authenticated User
```

Passwords are never stored as plain text.

---

# 🔑 API Documentation

All API routes are prefixed with:

```text
/api
```

---

## Authentication APIs

### Register

```http
POST /api/auth/register
```

Request:

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123"
}
```

---

### Login

```http
POST /api/auth/login
```

Request:

```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

---

### Forgot Password

```http
POST /api/auth/forgot-password
```

---

### Reset Password

```http
POST /api/auth/reset-password/:token
```

---

# 🎬 Movie APIs

```http
GET    /api/movies
GET    /api/movies/:id
POST   /api/movies
PUT    /api/movies/:id
DELETE /api/movies/:id
```

### Query Parameters

Example:

```text
GET /api/movies?genre=Action
GET /api/movies?search=Avatar
GET /api/movies?sort=popularity
GET /api/movies?releaseDate=2026-10-01
```

---

# 🏢 Theater APIs

```http
GET    /api/theaters
GET    /api/theaters/:id
POST   /api/theaters
PUT    /api/theaters/:id
DELETE /api/theaters/:id
```

---

# 🕐 Showtime APIs

```http
GET    /api/showtimes
GET    /api/showtimes/:id
POST   /api/showtimes
PUT    /api/showtimes/:id
DELETE /api/showtimes/:id
```

---

# 💺 Seat APIs

```http
GET  /api/seats/:showtimeId
POST /api/seats/lock
POST /api/seats/unlock
```

---

# 🎟️ Booking APIs

```http
POST /api/bookings
GET  /api/bookings
GET  /api/bookings/:id
PUT  /api/bookings/:id/cancel
```

---

# 💳 Payment APIs

```http
POST /api/payment/create-order
POST /api/payment/verify
```

---

# 👨‍💼 Admin APIs

Admin routes require:

```text
JWT Authentication
+
Admin Role
```

Example:

```http
GET    /api/admin/dashboard
GET    /api/admin/analytics

POST   /api/admin/movies
PUT    /api/admin/movies/:id
DELETE /api/admin/movies/:id

POST   /api/admin/theaters
PUT    /api/admin/theaters/:id
DELETE /api/admin/theaters/:id

POST   /api/admin/showtimes
PUT    /api/admin/showtimes/:id
DELETE /api/admin/showtimes/:id
```

---

# 🔌 Socket.io Events

The application uses Socket.io for real-time seat synchronization.

## Client → Server

```text
join_showtime
lock_seats
unlock_seats
leave_showtime
```

## Server → Client

```text
seat_locked
seat_unlocked
seat_booked
seat_expired
seat_state_updated
```

Example:

```javascript
socket.emit("join_showtime", {
  showtimeId
});

socket.emit("lock_seats", {
  showtimeId,
  seatIds
});
```

The server broadcasts the updated state to other clients connected to the same showtime.

---

# ⏱️ Seat Locking Logic

Seat locking must be performed on the backend rather than relying only on the frontend.

## Lock Flow

```text
Client
  ↓
Request seat lock
  ↓
Start MongoDB transaction
  ↓
Check seat status
  ↓
Check existing hold expiry
  ↓
If available → hold seat
  ↓
Set heldBy
  ↓
Set holdExpiresAt
  ↓
Commit transaction
  ↓
Emit Socket.io event
```

## Timeout

Each temporary hold lasts:

```text
5 minutes
```

After expiration:

```text
held → available
```

The release operation should be handled server-side.

---

# 🔒 Concurrency and Booking Safety

To prevent double booking:

1. Never trust seat status from the frontend.
2. Validate seat availability on the backend.
3. Use MongoDB transactions for atomic booking operations.
4. Use conditional updates when locking seats.
5. Store a hold expiration timestamp.
6. Verify the user who owns the hold before confirming payment.
7. Verify Razorpay payment on the backend.
8. Mark seats as booked only after successful payment verification.
9. Release expired or failed holds.
10. Use Socket.io only for synchronization; the database remains the source of truth.

### Important Principle

```text
Frontend
   ↓
Display State

Backend
   ↓
Business Rules

MongoDB
   ↓
Source of Truth
```

---

# 💰 Ticket Pricing

FlimFlex supports different ticket types.

Example:

```text
Regular  → ₹150
Premium  → ₹250
Child    → ₹100
```

The actual prices can be configured per showtime.

Example calculation:

```text
2 Regular × ₹150 = ₹300
1 Premium × ₹250 = ₹250
1 Child × ₹100   = ₹100

Total = ₹650
```

Currency formatting:

```javascript
const formatCurrency = (value) => {
  return value.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  });
};
```

---

# 💳 Razorpay Payment Flow

```text
User
 ↓
Checkout
 ↓
Backend creates Razorpay Order
 ↓
Razorpay Checkout
 ↓
Payment
 ↓
Razorpay returns payment details
 ↓
Backend verifies payment signature
 ↓
Confirm Booking
 ↓
Mark Seats as Booked
 ↓
Send Confirmation
```

### Important

The frontend should never be treated as the final authority for payment success.

Payment verification must be performed by the backend.

---

# 📧 Email Notifications

Nodemailer is used for email notifications.

Notifications can include:

- Booking confirmation
- Booking ID
- Movie name
- Theater
- Showtime
- Selected seats
- Ticket types
- Total amount
- Payment status

Example:

```text
Subject: FlimFlex Booking Confirmation

Booking ID: FLM123456

Movie: Example Movie
Theater: FlimFlex Cinemas
Date: 01 October 2026
Time: 07:30 PM
Seats: A5, A6

Total Amount: ₹500

Thank you for booking with FlimFlex!
```

---

# 📱 SMS Notifications

Twilio can be used to send:

- Booking confirmation
- Payment confirmation
- Booking cancellation
- Important booking updates

---

# 📊 Admin Analytics

The admin dashboard can display:

- Total bookings
- Total revenue
- Total users
- Total movies
- Total theaters
- Popular movies
- Most-booked shows
- Daily bookings
- Monthly revenue
- Booking status distribution

Chart.js can be used for:

```text
Line Chart
Bar Chart
Pie / Doughnut Chart
```

---

# 📄 Frontend Pages

## Public Pages

```text
/
├── Home
├── Movies
├── Movie Details
├── Login
├── Register
├── Forgot Password
└── Reset Password
```

## User Pages

```text
/profile
/bookings
/showtimes
/seats
/checkout
/booking-confirmation
```

## Admin Pages

```text
/admin
/admin/movies
/admin/theaters
/admin/screens
/admin/showtimes
/admin/bookings
/admin/analytics
```

---

# 🎨 UI Design

The FlimFlex interface is inspired by the general workflow of modern movie-booking platforms.

The implementation uses:

- React
- Material UI
- CSS
- Responsive layouts
- Interactive seat maps
- Movie cards
- Showtime cards
- Booking summary components
- Admin dashboard components

The project does not depend on Tailwind CSS.

---

# 🖥️ Installation

## Prerequisites

Install the following:

- Node.js
- npm
- MongoDB
- Git
- VS Code

Optional:

- MongoDB Compass
- Postman

---

# 📥 Clone Repository

```bash
git clone https://github.com/your-username/FlimFlex.git

cd FlimFlex
```

---

# 📦 Install Backend

```bash
cd backend

npm install
```

---

# 📦 Install Frontend

Open another terminal:

```bash
cd frontend

npm install
```

---

# 🔑 Environment Variables

## Backend

Create:

```text
backend/.env
```

Example:

```env
PORT=5000

MONGO_URI=your_mongodb_connection_string

JWT_SECRET=your_jwt_secret

RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret

EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_USER=your_email
EMAIL_PASSWORD=your_email_password

TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=your_twilio_phone_number

CLIENT_URL=http://localhost:5173
```

---

## Frontend

Create:

```text
frontend/.env
```

Example:

```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_RAZORPAY_KEY_ID=your_razorpay_key_id
```

### Security

Never commit `.env` files.

Add the following to `.gitignore`:

```text
.env
.env.local
node_modules/
dist/
```

---

# ▶️ Run the Application

## Start Backend

```bash
cd backend

npm run dev
```

Backend:

```text
http://localhost:5000
```

---

## Start Frontend

Open another terminal:

```bash
cd frontend

npm run dev
```

Frontend:

```text
http://localhost:5173
```

---

# 🧪 Testing

Recommended tools:

- Postman
- MongoDB Compass
- Browser DevTools

## Test Cases

### Authentication

```text
✓ Register with valid details
✓ Register with existing email
✓ Login with valid credentials
✓ Login with invalid credentials
✓ Forgot password
✓ Reset password
✓ Protected route access
✓ Admin authorization
```

### Movies

```text
✓ Browse movies
✓ Search movies
✓ Filter movies
✓ View movie details
✓ Admin creates movie
✓ Admin updates movie
✓ Admin deletes movie
```

### Booking

```text
✓ Select theater
✓ Select date
✓ Select showtime
✓ Select seats
✓ Lock seats
✓ Prevent duplicate seat booking
✓ Seat timeout
✓ Release expired seats
✓ Calculate total price
✓ Successful payment
✓ Failed payment
✓ Booking confirmation
```

### Real-Time

```text
✓ Multiple users connect
✓ User joins showtime room
✓ User locks seat
✓ Other users receive update
✓ User releases seat
✓ Other users receive update
✓ Expired seat becomes available
```

---

# 🚀 Deployment

## Frontend – Vercel

Build the frontend:

```bash
cd frontend

npm run build
```

Deploy the `frontend` project through Vercel.

Configure:

```env
VITE_API_URL=https://your-backend-domain/api
VITE_SOCKET_URL=https://your-backend-domain
VITE_RAZORPAY_KEY_ID=your_razorpay_key_id
```

---

## Backend – Heroku

Install Heroku CLI and login:

```bash
heroku login
```

Create application:

```bash
heroku create flimflex-backend
```

Configure environment variables:

```bash
heroku config:set MONGO_URI="your_mongodb_uri"
heroku config:set JWT_SECRET="your_jwt_secret"
heroku config:set RAZORPAY_KEY_ID="your_key"
heroku config:set RAZORPAY_KEY_SECRET="your_secret"
```

Deploy:

```bash
git push heroku main
```

> Make sure the backend binds to the hosting provider's assigned `PORT`.

---

# 🌐 Production Architecture

```text
                         Internet Users
                               │
                               ▼
                    ┌─────────────────────┐
                    │       Vercel        │
                    │   React Frontend    │
                    └──────────┬──────────┘
                               │
                         HTTPS / REST
                               │
                               ▼
                    ┌─────────────────────┐
                    │       Backend       │
                    │ Express + Node.js   │
                    │     + Socket.io     │
                    └──────────┬──────────┘
                               │
              ┌────────────────┼────────────────┐
              │                │                │
              ▼                ▼                ▼
          MongoDB          Razorpay         Services
                                             │
                                      ┌──────┴──────┐
                                      ▼             ▼
                                  Nodemailer      Twilio
```

---

# 🔒 Security Best Practices

- Hash passwords using bcrypt.
- Use strong JWT secrets.
- Keep secrets in environment variables.
- Validate all incoming requests.
- Sanitize user input.
- Protect admin routes with role-based authorization.
- Use HTTPS in production.
- Never expose Razorpay secret keys to the frontend.
- Verify Razorpay signatures on the backend.
- Never trust client-side seat availability.
- Use MongoDB transactions for critical booking operations.
- Validate seat ownership before completing a booking.
- Prevent duplicate booking requests.
- Configure CORS for trusted frontend origins.
- Add rate limiting to authentication endpoints.
- Do not expose sensitive error details in production.

---

# 🔮 Future Enhancements

Possible future improvements include:

- 🤖 AI-powered movie recommendations
- ⭐ Movie ratings and reviews
- ❤️ Watchlist / Favorites
- 🎁 Coupon and promotional code system
- 🎟️ QR-code digital tickets
- 📍 Location-based theater discovery
- 🔔 Push notifications
- 🌐 Multi-language support
- 💳 Additional payment methods
- 📊 Advanced analytics
- ☁️ Cloud image storage
- ⚡ Redis-based distributed seat locking
- 📦 Microservices architecture
- 🔍 Advanced movie recommendation engine
- 📱 Progressive Web App support

---

# 🧠 Key Engineering Concepts Demonstrated

This project demonstrates practical implementation of:

- Full-stack web development
- RESTful API design
- JWT authentication
- Role-based authorization
- MongoDB schema design
- Mongoose
- Database transactions
- Concurrency handling
- Real-time communication
- WebSocket-based synchronization
- Temporary resource locking
- Payment gateway integration
- Email and SMS services
- API security
- Admin dashboard development
- Data visualization
- Responsive UI development
- Deployment and environment configuration

---

# 📈 Project Highlights

```text
Frontend       → React + Vite
Backend        → Node.js + Express
Database       → MongoDB
Authentication → JWT
Real-Time      → Socket.io
Payment        → Razorpay
Email          → Nodemailer
SMS            → Twilio
Analytics      → Chart.js
UI             → Material UI + CSS
```

---

# 👨‍💻 Author

## Nandan N. Bhatkal

**M.Tech – Computer Science and Engineering**

FlimFlex was developed as a full-stack project to demonstrate real-time web application development, concurrency handling, payment integration, and scalable backend architecture.

---

# 📄 License

This project is developed for **educational, academic, and portfolio purposes**.

If you use or extend this project, please provide appropriate attribution.

---

# ⭐ Acknowledgements

- React
- Vite
- Node.js
- Express.js
- MongoDB
- Mongoose
- Socket.io
- Razorpay
- Nodemailer
- Twilio
- Material UI
- Chart.js

---

## 🎬 FlimFlex

> **Discover. Select. Book. Enjoy.**
