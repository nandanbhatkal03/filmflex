import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/hooks/query-keys';
import { statusOf as statusOfError } from '@/lib/query-client';
import { Loader2 } from 'lucide-react';
import { showtimesAPI } from '@/utils/api';
import { subscribeToSeats } from '@/utils/socket';

type SeatStatus = 'available' | 'selected' | 'reserved' | 'locked';

interface SeatProps {
  id: string;
  status: SeatStatus;
  onClick: (id: string) => void;
}

const Seat: React.FC<SeatProps> = ({ id, status, onClick }) => {
  const clickable = status === 'available' || status === 'selected';
  return (
    <button
      type="button"
      className={`seat ${
        status === 'available'
          ? 'seat-available'
          : status === 'selected'
          ? 'seat-selected'
          : status === 'locked'
          ? 'seat-locked'
          : 'seat-reserved'
      }`}
      disabled={!clickable}
      // The name starts from the visible number so voice control ("click 5") finds the seat.
      aria-label={`Row ${id[0]} seat ${id.slice(1)}, ${status}`}
      aria-pressed={status === 'selected'}
      onClick={() => clickable && onClick(id)}
    >
      {id.slice(1)}
    </button>
  );
};

interface SeatGridProps {
  showtimeId: string;
  onSeatSelect: (seats: string[]) => void;
  /** Change this number to reload the layout from the server (keeps still-available selections). */
  refreshKey?: number;
  /** Seats the server says are no longer available; they are deselected. */
  unavailableSeats?: string[];
}

interface LayoutCell {
  id: string;
  status: 'available' | 'reserved' | 'locked';
  lockedByYou?: boolean;
}

const MAX_SEATS = 10;

const SeatGrid: React.FC<SeatGridProps> = ({ showtimeId, onSeatSelect, refreshKey = 0, unavailableSeats = [] }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [limitHit, setLimitHit] = useState(false);
  const onSeatSelectRef = useRef(onSeatSelect);
  onSeatSelectRef.current = onSeatSelect;

  // Tell the parent after each change. (Calling it inside a setSelected updater would
  // update the parent while this component renders, which React warns about.)
  useEffect(() => {
    onSeatSelectRef.current(selected);
  }, [selected]);

  const updateSelected = setSelected;

  // The seat map is a query; seat events from other customers invalidate it (Socket.IO).
  const queryClient = useQueryClient();
  const layoutQuery = useQuery({
    queryKey: qk.showtimes.seats(showtimeId),
    queryFn: () => showtimesAPI.getSeatLayout(showtimeId),
    enabled: Boolean(showtimeId),
    staleTime: 0,
  });
  const { refetch } = layoutQuery;
  const loading = layoutQuery.isPending;
  const error = layoutQuery.isError
    ? statusOfError(layoutQuery.error) === 404
      ? 'This showtime no longer exists.'
      : 'Failed to load the seat layout. Please try again.'
    : null;

  const layout = useMemo(() => {
    const data = layoutQuery.data;
    if (!data) return null;
    const status: Record<string, LayoutCell['status']> = {};
    const mine: string[] = [];
    const rowKeys = Object.keys(data.seatLayout);
    for (const row of rowKeys) {
      for (const cell of Object.values(data.seatLayout[row]) as LayoutCell[]) {
        status[cell.id] = cell.status;
        if (cell.lockedByYou) mine.push(cell.id);
      }
    }
    return {
      rows: rowKeys,
      seatsPerRow: data.seatsPerRow || Math.max(...rowKeys.map((r) => Object.keys(data.seatLayout[r]).length)),
      status,
      mine,
      price: Number(data.price) || 0,
      bookable: data.bookable !== false,
    };
  }, [layoutQuery.data]);
  const rows = layout?.rows ?? [];
  const seatsPerRow = layout?.seatsPerRow ?? 0;
  const serverStatus = layout?.status ?? {};
  const price = layout?.price ?? 0;
  const bookable = layout?.bookable ?? true;

  // Keep selections that are still free; on the first load, restore seats this user still holds.
  const firstLoad = useRef(true);
  useEffect(() => {
    if (!layout) return;
    const isFirst = firstLoad.current;
    firstLoad.current = false;
    setSelected((prev) => (isFirst && prev.length === 0 ? layout.mine : prev).filter((id) => layout.status[id] === 'available'));
  }, [layout]);

  useEffect(() => {
    if (refreshKey > 0) refetch();
  }, [refreshKey, refetch]);

  useEffect(() => {
    if (unavailableSeats.length) {
      setSelected((prev) => {
        return prev.filter((s) => !unavailableSeats.includes(s));
      });
    }
  }, [unavailableSeats]);

  // Live updates from other customers. Our own locks are reloaded rather than shown as "locked".
  useEffect(() => {
    if (!showtimeId) return;
    return subscribeToSeats(showtimeId, () => queryClient.invalidateQueries({ queryKey: qk.showtimes.seats(showtimeId) }));
  }, [showtimeId, queryClient]);

  const handleSeatClick = (id: string) => {
    if (selected.includes(id)) {
      setLimitHit(false);
      updateSelected(selected.filter((s) => s !== id));
    } else if (selected.length >= MAX_SEATS) {
      setLimitHit(true);
    } else {
      updateSelected([...selected, id]);
    }
  };

  const statusOf = (id: string): SeatStatus => {
    if (selected.includes(id)) return 'selected';
    return serverStatus[id] || 'reserved';
  };

  if (loading) {
    return (
      <div className="w-full flex flex-col items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Loading seat layout...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full flex flex-col items-center justify-center py-12">
        <p className="text-red-500 mb-4">{error}</p>
        <button className="px-4 py-2 bg-primary text-white rounded-md" onClick={() => refetch()}>
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto">
      {!bookable && (
        <p className="mb-6 text-center text-yellow-500">This show has started or was cancelled, so it can no longer be booked.</p>
      )}
      <div className="mb-8 flex flex-col items-center">
        <div className="w-full h-2 bg-filmflex-primary rounded mb-10"></div>
        <div className="text-center text-muted-foreground text-sm">SCREEN</div>
      </div>

      <div className="flex justify-center mb-10 overflow-x-auto">
        <div>
          {rows.map((row) => (
            <div key={row} className="flex items-center mb-2">
              <div className="w-6 text-center font-medium text-muted-foreground">{row}</div>
              <div className="flex">
                {Array.from({ length: seatsPerRow }).map((_, index) => {
                  const seatId = `${row}${index + 1}`;
                  if (!(seatId in serverStatus)) return <div key={seatId} className="seat invisible" aria-hidden />;
                  return <Seat key={seatId} id={seatId} status={bookable ? statusOf(seatId) : 'reserved'} onClick={handleSeatClick} />;
                })}
              </div>
              <div className="w-6 text-center font-medium text-muted-foreground">{row}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-6 text-center">
        <p className="text-filmflex-primary-text font-medium">Price per seat: ₹{price.toFixed(2)}</p>
        {limitHit && <p className="text-sm text-yellow-500 mt-1">You can book up to {MAX_SEATS} seats at a time.</p>}
      </div>

      <div className="flex justify-center gap-6 flex-wrap">
        <div className="flex items-center">
          <div className="w-5 h-5 bg-muted rounded mr-2"></div>
          <span className="text-sm text-muted-foreground">Available</span>
        </div>
        <div className="flex items-center">
          <div className="w-5 h-5 bg-primary rounded mr-2"></div>
          <span className="text-sm text-muted-foreground">Selected</span>
        </div>
        <div className="flex items-center">
          <div className="w-5 h-5 bg-muted/30 rounded mr-2"></div>
          <span className="text-sm text-muted-foreground">Reserved</span>
        </div>
        <div className="flex items-center">
          <div className="w-5 h-5 bg-yellow-500/70 rounded mr-2"></div>
          <span className="text-sm text-muted-foreground">Held by another customer</span>
        </div>
      </div>
    </div>
  );
};

export default SeatGrid;
