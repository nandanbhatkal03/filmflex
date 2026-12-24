/**
 * Real-time seat updates. Clients join a room per showtime and receive
 * seat_locked / seat_unlocked / seat_booked events. Locking itself stays REST-only.
 */
let io = null;

const room = (showtimeId) => `showtime:${showtimeId}`;
const isObjectId = (s) => typeof s === 'string' && /^[a-f0-9]{24}$/i.test(s);

function init(server, corsOrigins) {
  const { Server } = require('socket.io');
  io = new Server(server, { cors: { origin: corsOrigins, methods: ['GET', 'POST'] } });
  io.on('connection', (socket) => {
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

function emit(event, showtimeId, seats) {
  if (!io || !seats || seats.length === 0) return;
  io.to(room(String(showtimeId))).emit(event, { showtimeId: String(showtimeId), seats });
}

module.exports = {
  init,
  seatsLocked: (id, seats) => emit('seat_locked', id, seats),
  seatsUnlocked: (id, seats) => emit('seat_unlocked', id, seats),
  seatsBooked: (id, seats) => emit('seat_booked', id, seats),
  close: () => (io ? io.close() : undefined),
};
