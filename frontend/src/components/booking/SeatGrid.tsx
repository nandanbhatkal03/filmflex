import React, { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';

interface SeatProps {
  id: string;
  status: "available" | "selected" | "reserved" | "locked";
  onClick: (id: string) => void;
}

const Seat: React.FC<SeatProps> = ({ id, status, onClick }) => {
  return (
    <div 
      className={`seat ${
        status === "available" 
          ? "seat-available" 
          : status === "selected" 
          ? "seat-selected" 
          : status === "locked"
          ? "seat-locked"
          : "seat-reserved"
      }`}
      onClick={() => (status === "available") && onClick(id)}
    >
      {id.charAt(id.length - 1)}
    </div>
  );
};

interface SeatGridProps {
  showtimeId: string;
  onSeatSelect: (seats: string[]) => void;
  initialSelectedSeats?: string[];
}

interface SeatLayoutData {
  [row: string]: {
    [seat: string]: {
      id: string;
      status: "available" | "reserved" | "locked";
    }
  }
}

// Function to generate a default seat layout if the API call fails
const generateDefaultSeatLayout = (showtimeId: string) => {
  console.log('Generating default seat layout for showtime:', showtimeId);
  
  // Default configuration: 8 rows (A-H) with 10 seats each
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const seatsPerRow = 10;
  const seatLayout: any = {};
  
  // Use a deterministic approach instead of random to prevent fluctuation
  // We'll use the showtime ID to determine which seats are reserved
  const showtimeIdSum = showtimeId.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  
  rows.forEach(row => {
    seatLayout[row] = {};
    for (let i = 1; i <= seatsPerRow; i++) {
      const seatId = `${row}${i}`;
      // Use a deterministic formula based on the seat position and showtime ID
      const isReserved = ((row.charCodeAt(0) * i + showtimeIdSum) % 10) > 7;
      seatLayout[row][i] = {
        id: seatId,
        status: isReserved ? 'reserved' : 'available'
      };
    }
  });
  
  return {
    showtimeId,
    seatLayout,
    price: 299.00, // More appropriate price in Indian Rupees
    availableSeats: 80,
    totalSeats: 100
  };
};

const SeatGrid: React.FC<SeatGridProps> = ({ showtimeId, onSeatSelect, initialSelectedSeats = [] }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seatLayout, setSeatLayout] = useState<SeatLayoutData>({});
  const [seats, setSeats] = useState<Record<string, "available" | "selected" | "reserved" | "locked">>({});
  const [rows, setRows] = useState<string[]>([]);
  const [seatsPerRow, setSeatsPerRow] = useState<number>(0);
  const [price, setPrice] = useState<number>(0);
  
  // Reference to track if the component is mounted
  const isMounted = React.useRef(true);
  
  // Generate default seat layout only once per showtime ID
  const defaultLayoutRef = React.useRef<any>(null);
  
  // Fetch seat layout from the backend
  useEffect(() => {
    // Set the mounted flag to true when the component mounts
    isMounted.current = true;
    
    // Cleanup function to set mounted flag to false when component unmounts
    return () => {
      isMounted.current = false;
    };
  }, []);
  
  // Effect to fetch seat layout data
  useEffect(() => {
    const fetchSeatLayout = async () => {
      try {
        // Only proceed if the component is still mounted
        if (!isMounted.current) return;
        
        setLoading(true);
        setError(null);
        
        console.log('Fetching seat layout for showtime:', showtimeId);
        
        // Generate default layout only once per showtime ID
        if (!defaultLayoutRef.current || defaultLayoutRef.current.showtimeId !== showtimeId) {
          defaultLayoutRef.current = generateDefaultSeatLayout(showtimeId);
        }
        
        // Use the cached default layout
        const defaultData = defaultLayoutRef.current;
        setSeatLayout(defaultData.seatLayout);
        setPrice(299.00); // Updated price in Indian Rupees
        
        // Then try to fetch the real data from the API
        try {
          // Import the API here to avoid circular dependencies
          const { showtimesAPI } = await import('@/utils/api');
          const apiData = await showtimesAPI.getSeatLayout(showtimeId);
          
          // Only update if the component is still mounted
          if (isMounted.current) {
            // If API call succeeds, update with real data
            console.log('API call succeeded, updating with real data');
            setSeatLayout(apiData.seatLayout);
            setPrice(typeof apiData.price === 'string' ? parseFloat(apiData.price) : apiData.price);
          }
        } catch (apiError) {
          if (isMounted.current) {
            console.log('Using default seat layout due to API error');
            // We already have the default data loaded, so just log the error
            console.error('API error fetching seat layout:', apiError);
          }
        }
        
        // Only proceed if component is still mounted
        if (!isMounted.current) return;
        
        // Get the current layout (either from API or default)
        const currentLayout = seatLayout && Object.keys(seatLayout).length > 0 ? 
          seatLayout : defaultData.seatLayout;
          
        // Extract rows and seats per row - only if not already set
        if (rows.length === 0) {
          const rowsFromData = Object.keys(currentLayout).sort();
          setRows(rowsFromData);
          
          if (rowsFromData.length > 0) {
            const firstRow = rowsFromData[0];
            setSeatsPerRow(Object.keys(currentLayout[firstRow]).length);
          }
        }
        
        // Convert seat layout to our internal format
        // Only do this if seats object is empty or we have new data from API
        if (Object.keys(seats).length === 0) {
          const seatsFromData: Record<string, "available" | "selected" | "reserved" | "locked"> = {};
          
          Object.keys(currentLayout).forEach(row => {
            Object.keys(currentLayout[row]).forEach(seatNum => {
              const seatId = currentLayout[row][seatNum].id;
              const status = currentLayout[row][seatNum].status;
              seatsFromData[seatId] = status as "available" | "reserved" | "locked";
            });
          });
          
          // Apply initial selected seats if provided
          if (initialSelectedSeats && initialSelectedSeats.length > 0) {
            initialSelectedSeats.forEach(seatId => {
              if (seatsFromData[seatId] === "available") {
                seatsFromData[seatId] = "selected";
              }
            });
          }
          
          setSeats(seatsFromData);
        }
        
        setLoading(false);
      } catch (error) {
        console.error('Error fetching seat layout:', error);
        setError('Failed to load seat layout. Please try again.');
        setLoading(false);
      }
    };
    
    fetchSeatLayout();
  }, [showtimeId, initialSelectedSeats]);
  
  const handleSeatClick = (id: string) => {
    const newSeats = { ...seats };
    
    if (newSeats[id] === "available") {
      newSeats[id] = "selected";
    } else if (newSeats[id] === "selected") {
      newSeats[id] = "available";
    }
    
    setSeats(newSeats);
    
    // Pass selected seats to parent component
    const selectedSeats = Object.entries(newSeats)
      .filter(([_, status]) => status === "selected")
      .map(([id]) => id);
    
    onSeatSelect(selectedSeats);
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
        <button 
          className="px-4 py-2 bg-primary text-white rounded-md"
          onClick={() => window.location.reload()}
        >
          Try Again
        </button>
      </div>
    );
  }
  
  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="mb-8 flex flex-col items-center">
        <div className="w-full h-2 bg-filmflex-primary rounded mb-10"></div>
        <div className="text-center text-muted-foreground text-sm">SCREEN</div>
      </div>
      
      <div className="flex justify-center mb-10">
        <div>
          {rows.map((row) => (
            <div key={row} className="flex items-center mb-2">
              <div className="w-6 text-center font-medium text-muted-foreground">{row}</div>
              <div className="flex">
                {Array.from({ length: seatsPerRow }).map((_, index) => {
                  const seatId = `${row}${index + 1}`;
                  return (
                    <Seat 
                      key={seatId}
                      id={seatId}
                      status={seats[seatId] || "reserved"}
                      onClick={handleSeatClick}
                    />
                  );
                })}
              </div>
              <div className="w-6 text-center font-medium text-muted-foreground">{row}</div>
            </div>
          ))}
        </div>
      </div>
      
      <div className="mb-6 text-center">
        <p className="text-primary font-medium">Price per seat: ₹{price.toFixed(2)}</p>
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
          <span className="text-sm text-muted-foreground">Temporarily Unavailable</span>
        </div>
      </div>
    </div>
  );
};

export default SeatGrid;
