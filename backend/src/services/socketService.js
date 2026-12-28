/**
 * Real-time updates over Socket.IO. Sockets only receive events; every change
 * still goes through the REST API.
 *
 * Everyone:
 *   catalog_changed       { entity: 'movie'|'theater'|'showtime'|'promo', action, id? }
 *   showtime_availability { showtimeId, availableSeats, totalSeats }
 * Clients in a showtime's room (join_showtime):
 *   seat_locked / seat_unlocked / seat_booked { showtimeId, seats }
 * Admins only (the handshake carries the admin session cookie; browsers: io(url, { withCredentials: true })):
 *   admin_stats_changed   { reason, showtimeId? }
 */
let io = null;

const ADMIN_ROOM = 'admins';
const room = (showtimeId) => `showtime:${showtimeId}`;
const isObjectId = (s) => typeof s === 'string' && /^[a-f0-9]{24}$/i.test(s);

function init(server, corsOrigins) {
  const { Server } = require('socket.io');
  // Required here, not at the top: auth pulls in the User model, and this file is
  // also loaded by code (and tests) that never start a socket server.
  const { userFromToken } = require('../middleware/auth');
  const { parseCookieHeader, SESSION_COOKIES } = require('../utils/session');
  io = new Server(server, { cors: { origin: corsOrigins, methods: ['GET', 'POST'], credentials: true } });

  // The admin session cookie (sent with the handshake) opens the admin room. Without it,
  // or with a bad one, the socket still gets public events.
  io.use(async (socket, next) => {
    const token = parseCookieHeader(socket.handshake.headers.cookie)[SESSION_COOKIES.admin];
    if (token) {
      try {
        const user = await userFromToken(token);
        socket.data.isAdmin = user.role === 'admin';
      } catch {
        socket.data.isAdmin = false;
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.data.isAdmin) socket.join(ADMIN_ROOM);
    socket.on('join_showtime', (payload) => {
      const id = payload && payload.showtimeId;
      if (isObjectId(id)) socket.join(room(id));
    });
    socket.on('leave_showtime', (payload) => {
      const id = payload && payload.showtimeId;
      if (isObjectId(id)) socket.leave(room(id));
    });
  });
  return io;
}

function emitSeats(event, showtimeId, seats) {
  if (!io || !seats || seats.length === 0) return;
  io.to(room(String(showtimeId))).emit(event, { showtimeId: String(showtimeId), seats });
}

function catalogChanged(entity, action, id) {
  if (!io) return;
  io.emit('catalog_changed', { entity, action, ...(id ? { id: String(id) } : {}) });
}

function availability(showtime) {
  if (!io || !showtime) return;
  io.emit('showtime_availability', {
    showtimeId: String(showtime._id),
    availableSeats: Math.max(0, showtime.totalSeats - (showtime.bookedCount || 0)),
    totalSeats: showtime.totalSeats,
  });
}

function adminStatsChanged(reason, showtimeId) {
  if (!io) return;
  io.to(ADMIN_ROOM).emit('admin_stats_changed', { reason, ...(showtimeId ? { showtimeId: String(showtimeId) } : {}) });
}

module.exports = {
  init,
  seatsLocked: (id, seats) => emitSeats('seat_locked', id, seats),
  seatsUnlocked: (id, seats) => emitSeats('seat_unlocked', id, seats),
  seatsBooked: (id, seats) => emitSeats('seat_booked', id, seats),
  catalogChanged,
  availability,
  adminStatsChanged,
  close: () => (io ? io.close() : undefined),
};
