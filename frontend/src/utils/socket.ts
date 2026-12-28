import { API_ORIGIN } from './api';
import type { AdminStatsChanged, CatalogChanged, SeatEvent, ShowtimeAvailability } from '@/types/api.generated';

/**
 * Socket.IO client for live updates: seat maps, seat counts, catalog changes
 * and (for a logged-in admin) booking news. The backend serves the client
 * script itself (/socket.io/socket.io.js), so no frontend package is needed.
 * If the script can't load, the app still works: the seat grid just won't
 * update live.
 */
/** What the server sends on each event (see backend/src/contracts). */
type ServerEvents = {
  seat_locked: SeatEvent;
  seat_unlocked: SeatEvent;
  seat_booked: SeatEvent;
  catalog_changed: CatalogChanged;
  showtime_availability: ShowtimeAvailability;
  admin_stats_changed: AdminStatsChanged;
  connect: void;
};
type Handler<E extends keyof ServerEvents> = (payload: ServerEvents[E]) => void;

/** The part of the Socket.IO client this app uses. */
type Socket = {
  emit: (event: 'join_showtime' | 'leave_showtime', payload: { showtimeId: string }) => void;
  on: <E extends keyof ServerEvents>(event: E, cb: Handler<E>) => void;
  off: <E extends keyof ServerEvents>(event: E, cb: Handler<E>) => void;
  connect: () => void;
  disconnect: () => void;
  connected: boolean;
};
type SocketIoGlobal = (url: string, options: object) => Socket;

// Which admin (if any) was logged in when the socket connected. The server reads the
// HttpOnly ff_admin cookie at the handshake and puts admin sockets in an admin-only
// room, so a login or logout afterwards needs a reconnect.
const currentAdminId = (): string | null => {
  try {
    return JSON.parse(localStorage.getItem('adminUser') || 'null')?._id ?? null;
  } catch {
    return null;
  }
};
let connectedAdminId: string | null = null;

let socketPromise: Promise<Socket | null> | null = null;

function loadClient(): Promise<Socket | null> {
  return new Promise((resolve) => {
    const w = window as Window & { io?: SocketIoGlobal };
    const connect = () => {
      if (!w.io) return resolve(null);
      const io = w.io;
      try {
        resolve(
          io(API_ORIGIN, {
            transports: ['websocket', 'polling'],
            withCredentials: true, // send the session cookies with the handshake
            // Evaluated on every (re)connect; records who the server will see.
            auth: (cb: (data: object) => void) => {
              connectedAdminId = currentAdminId();
              cb({});
            },
          })
        );
      } catch {
        resolve(null);
      }
    };
    if (w.io) return connect();
    const script = document.createElement('script');
    script.src = `${API_ORIGIN}/socket.io/socket.io.min.js`;
    script.async = true;
    script.onload = connect;
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

export function getSocket(): Promise<Socket | null> {
  if (!socketPromise) socketPromise = loadClient();
  return socketPromise;
}

export type SeatUpdate = { type: 'locked' | 'unlocked' | 'booked'; seats: string[] };

/** Subscribes to seat changes for one showtime. Returns an unsubscribe function. */
export function subscribeToSeats(showtimeId: string, onUpdate: (u: SeatUpdate) => void): () => void {
  let active = true;
  let cleanup = () => {};
  getSocket().then((socket) => {
    if (!socket || !active) return;
    const handler = (type: SeatUpdate['type']) => (p: SeatEvent) => {
      if (p.showtimeId === showtimeId) onUpdate({ type, seats: p.seats });
    };
    const onLocked = handler('locked');
    const onUnlocked = handler('unlocked');
    const onBooked = handler('booked');
    socket.on('seat_locked', onLocked);
    socket.on('seat_unlocked', onUnlocked);
    socket.on('seat_booked', onBooked);
    const join = () => socket.emit('join_showtime', { showtimeId });
    join();
    socket.on('connect', join); // re-join after reconnects
    cleanup = () => {
      socket.emit('leave_showtime', { showtimeId });
      socket.off('seat_locked', onLocked);
      socket.off('seat_unlocked', onUnlocked);
      socket.off('seat_booked', onBooked);
      socket.off('connect', join);
    };
  });
  return () => {
    active = false;
    cleanup();
  };
}

/** What changed: catalog entities, a showtime's seat count, or (admins only) bookings and revenue. */
export type LiveTopic = 'movie' | 'theater' | 'showtime' | 'promo' | 'availability' | 'stats';

/** Reconnects if the admin session changed since the socket connected (admin login or logout). */
async function syncAdminAuth(socket: Socket) {
  if (currentAdminId() !== connectedAdminId) {
    socket.disconnect();
    socket.connect();
  }
}

/**
 * Calls onChange(topic) whenever something in `topics` changes on the server, and
 * once after a reconnect (events may have been missed while offline).
 * Returns an unsubscribe function.
 */
export function subscribeLive(topics: LiveTopic[], onChange: (topic: LiveTopic | 'reconnect') => void): () => void {
  let active = true;
  let cleanup = () => {};
  const wants = new Set(topics);
  getSocket().then((socket) => {
    if (!socket || !active) return;
    if (wants.has('stats')) syncAdminAuth(socket);
    const onCatalog = (p: CatalogChanged) => {
      if (wants.has(p.entity)) onChange(p.entity);
    };
    const onAvailability = () => onChange('availability');
    const onStats = () => onChange('stats');
    let connectedOnce = socket.connected;
    const onConnect = () => {
      if (connectedOnce) onChange('reconnect');
      connectedOnce = true;
    };
    socket.on('catalog_changed', onCatalog);
    if (wants.has('availability')) socket.on('showtime_availability', onAvailability);
    if (wants.has('stats')) socket.on('admin_stats_changed', onStats);
    socket.on('connect', onConnect);
    cleanup = () => {
      socket.off('catalog_changed', onCatalog);
      socket.off('showtime_availability', onAvailability);
      socket.off('admin_stats_changed', onStats);
      socket.off('connect', onConnect);
    };
  });
  return () => {
    active = false;
    cleanup();
  };
}
