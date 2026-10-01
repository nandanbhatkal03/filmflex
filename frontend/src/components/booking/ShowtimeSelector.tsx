
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";

interface ShowtimeProps {
  date: string;
  times: { id: string; time: string; }[];
  onSelect: (dateId: string, timeId: string) => void;
}

const ShowtimeSelector: React.FC<ShowtimeProps> = ({
  date,
  times,
  onSelect
}) => {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  
  // Get the next 7 days for the date selector
  const getDates = () => {
    const dates = [];
    const today = new Date();
    
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(today.getDate() + i);
      
      const dateString = date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric'
      });
      
      const day = date.toLocaleDateString('en-US', { weekday: 'short' });
      const id = `date-${i}`;
      
      dates.push({ id, dateString, day, date });
    }
    
    return dates;
  };
  
  const dates = getDates();
  
  const handleDateClick = (dateId: string) => {
    setSelectedDate(dateId);
    setSelectedTime(null); // Reset time when date changes
  };
  
  const handleTimeClick = (timeId: string) => {
    setSelectedTime(timeId);
    if (selectedDate) {
      onSelect(selectedDate, timeId);
    }
  };
  
  return (
    <div>
      <h3 className="text-lg font-medium mb-4 flex items-center">
        <Calendar className="mr-2 h-5 w-5 text-filmflex-primary" /> 
        Select Date & Time
      </h3>
      
      <div className="grid grid-cols-3 md:grid-cols-7 gap-2 mb-6">
        {dates.map((dateObj) => (
          <button
            key={dateObj.id}
            className={cn(
              "flex flex-col items-center p-3 rounded-lg border transition-colors",
              selectedDate === dateObj.id
                ? "border-filmflex-primary bg-filmflex-primary/10"
                : "border-border hover:border-filmflex-primary/50"
            )}
            onClick={() => handleDateClick(dateObj.id)}
          >
            <span className="text-sm font-medium">{dateObj.day}</span>
            <span className="text-xl font-bold mt-1">{dateObj.dateString.split(" ")[1]}</span>
            <span className="text-xs text-muted-foreground mt-1">{dateObj.dateString.split(" ")[0]}</span>
          </button>
        ))}
      </div>
      
      {selectedDate && (
        <div>
          <h4 className="text-md font-medium mb-3">Available Showtimes</h4>
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
            {times.map((time) => (
              <Button
                key={time.id}
                onClick={() => handleTimeClick(time.id)}
                variant="outline"
                className={cn(
                  "border transition-colors",
                  selectedTime === time.id
                    ? "border-filmflex-primary bg-filmflex-primary/10 text-white"
                    : ""
                )}
              >
                {time.time}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ShowtimeSelector;
