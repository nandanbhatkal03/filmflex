import { API_ORIGIN } from './api';

/**
 * Socket.IO client for live updates: seat maps, seat counts, catalog changes
 * and (for a logged-in admin) booking news. The backend serves the client
 * script itself (/socket.io/socket.io.js), so no frontend package is needed.
 * If the script can't load, the app still works: the seat grid just won't
 * update live.
 */
type SeatEvent = { showtimeId: string; seats: string[] };
type Socket = {
  emit: (event: string, payload: unknown) => void;
  on: (event: string, cb: (payload: any) => void) => void;
  off: (event: string, cb: (payload: any) => void) => void;
  connect: () => void;
  disconnect: () => void;
  connected: boolean;
};

// The admin token the socket last connected with. The server puts admin sockets in
// an admin-only room when they connect, so a login afterwards needs a reconnect.
let connectedAdminToken: string | null = null;

let socketPromise: Promise<Socket | null> | null = null;

function loadClient(): Promise<Socket | null> {
  return new Promise((resolve) => {
    const w = window as any;
    const connect = () => {
      try {
        resolve(
          w.io(API_ORIGIN, {
            transports: ['websocket', 'polling'],
            // Evaluated on every (re)connect, so it always sends the current admin token.
            auth: (cb: (data: object) => void) => {
              connectedAdminToken = localStorage.getItem('adminToken');
              cb(connectedAdminToken ? { token: connectedAdminToken } : {});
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
    socket.on('connect', join as any); // re-join after reconnects
    cleanup = () => {
      socket.emit('leave_showtime', { showtimeId });
      socket.off('seat_locked', onLocked);
      socket.off('seat_unlocked', onUnlocked);
      socket.off('seat_booked', onBooked);
      socket.off('connect', join as any);
    };
  });
  return () => {
    active = false;
    cleanup();
  };
}

/** What changed: catalog entities, a showtime's seat count, or (admins only) bookings and revenue. */
export type LiveTopic = 'movie' | 'theater' | 'showtime' | 'promo' | 'availability' | 'stats';

/** Reconnects if the admin token changed since the socket connected (admin login or logout). */
async function syncAdminAuth(socket: Socket) {
  if (localStorage.getItem('adminToken') !== connectedAdminToken) {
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
    const onCatalog = (p: { entity: LiveTopic }) => wants.has(p.entity) && onChange(p.entity);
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
