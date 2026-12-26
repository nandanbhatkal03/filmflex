import { API_ORIGIN } from './api';

/**
 * Socket.IO client for live seat updates. The backend serves the client
 * script itself (/socket.io/socket.io.js), so no frontend package is needed.
 * If the script can't load, the app still works: the seat grid just won't
 * update live.
 */
type SeatEvent = { showtimeId: string; seats: string[] };
type Socket = {
  emit: (event: string, payload: unknown) => void;
  on: (event: string, cb: (payload: SeatEvent) => void) => void;
  off: (event: string, cb: (payload: SeatEvent) => void) => void;
  connected: boolean;
};

let socketPromise: Promise<Socket | null> | null = null;

function loadClient(): Promise<Socket | null> {
  return new Promise((resolve) => {
    const w = window as any;
    const connect = () => {
      try {
        resolve(w.io(API_ORIGIN, { transports: ['websocket', 'polling'] }));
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
