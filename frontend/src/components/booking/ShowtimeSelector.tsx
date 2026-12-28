import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectableShowtime {
  _id: string;
  date: string; // YYYY-MM-DD
  time: string;
  startsAt?: string;
  price: number | string;
  screen: string;
  availableSeats: number;
  status?: string;
  theaterId: { _id: string; name: string; location?: string } | string;
}

interface ShowtimeSelectorProps {
  showtimes: SelectableShowtime[];
  onSelect: (showtimeId: string) => void;
}

const dayLabel = (date: string) => {
  const d = new Date(`${date}T00:00:00`);
  return {
    day: d.toLocaleDateString("en-IN", { weekday: "short" }),
    num: d.getDate(),
    month: d.toLocaleDateString("en-IN", { month: "short" }),
  };
};

/** Lets the customer pick a date, then a time at a theater, from real showtimes. */
const ShowtimeSelector: React.FC<ShowtimeSelectorProps> = ({ showtimes, onSelect }) => {
  const bookable = useMemo(
    () =>
      showtimes
        .filter((s) => s.status !== "cancelled" && (!s.startsAt || new Date(s.startsAt) > new Date()))
        .sort((a, b) => (a.startsAt || "").localeCompare(b.startsAt || "")),
    [showtimes]
  );
  const dates = useMemo(() => [...new Set(bookable.map((s) => s.date))].sort(), [bookable]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedDate || !dates.includes(selectedDate)) setSelectedDate(dates[0] || null);
  }, [dates, selectedDate]);

  const byTheater = useMemo(() => {
    const groups = new Map<string, { name: string; times: SelectableShowtime[] }>();
    for (const s of bookable.filter((x) => x.date === selectedDate)) {
      const t = typeof s.theaterId === "string" ? { _id: s.theaterId, name: "Theater" } : s.theaterId;
      if (!groups.has(t._id)) groups.set(t._id, { name: t.name, times: [] });
      groups.get(t._id)!.times.push(s);
    }
    return [...groups.values()];
  }, [bookable, selectedDate]);

  if (dates.length === 0) {
    return (
      <div>
        <h3 className="text-lg font-medium mb-4 flex items-center">
          <Calendar className="mr-2 h-5 w-5 text-filmflex-primary-text" />
          Select Date & Time
        </h3>
        <p className="text-gray-400">No upcoming showtimes for this movie yet.</p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-lg font-medium mb-4 flex items-center">
        <Calendar className="mr-2 h-5 w-5 text-filmflex-primary-text" />
        Select Date & Time
      </h3>

      <div className="grid grid-cols-3 md:grid-cols-7 gap-2 mb-6">
        {dates.map((date) => {
          const { day, num, month } = dayLabel(date);
          return (
            <button
              key={date}
              className={cn(
                "flex flex-col items-center p-3 rounded-lg border transition-colors",
                selectedDate === date ? "border-filmflex-primary bg-filmflex-primary/10" : "border-border hover:border-filmflex-primary/50"
              )}
              onClick={() => {
                setSelectedDate(date);
                setSelectedTime(null);
              }}
            >
              <span className="text-sm font-medium">{day}</span>
              <span className="text-xl font-bold mt-1">{num}</span>
              <span className="text-xs text-muted-foreground mt-1">{month}</span>
            </button>
          );
        })}
      </div>

      <div className="space-y-5">
        {byTheater.map((group) => (
          <div key={group.name}>
            <h4 className="text-md font-medium mb-3">{group.name}</h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {group.times.map((s) => {
                const soldOut = s.availableSeats <= 0;
                return (
                  <Button
                    key={s._id}
                    onClick={() => {
                      setSelectedTime(s._id);
                      onSelect(s._id);
                    }}
                    disabled={soldOut}
                    variant="outline"
                    className={cn(
                      "h-auto flex-col py-2 border transition-colors",
                      selectedTime === s._id ? "border-filmflex-primary bg-filmflex-primary/10 text-white" : ""
                    )}
                  >
                    <span>{s.time}</span>
                    <span className="text-xs text-muted-foreground">
                      {soldOut ? "Sold out" : `Screen ${s.screen} · ₹${Number(s.price)}`}
                    </span>
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ShowtimeSelector;
