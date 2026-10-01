
import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  BarChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { adminDashboardAPI } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";

const Analytics: React.FC = () => {
  // State for data
  const [revenueData, setRevenueData] = useState<{ month: string; revenue: number }[]>([]);
  const [topMoviesData, setTopMoviesData] = useState<{ name: string; tickets: number }[]>([]);
  const [theaterData, setTheaterData] = useState<{ name: string; value: number }[]>([]);
  const [demographicsData, setDemographicsData] = useState<{ name: string; value: number }[]>([]);
  const [weeklyTrends, setWeeklyTrends] = useState<{ day: string; tickets: number }[]>([]);
  const [dailyTicketSales, setDailyTicketSales] = useState<{ date: string; tickets: number; price: number }[]>([]);
  const [movieRevenueData, setMovieRevenueData] = useState<{ 
    id: string;
    title: string;
    revenue: number;
    totalSeats: number;
    bookedSeats: number;
    availableSeats: number;
    releaseDate: string;
    endDate: string;
    posterUrl: string;
  }[]>([]);
  const [showtimeRevenueData, setShowtimeRevenueData] = useState<{
    id: string;
    movieId: string;
    movieTitle: string;
    theaterId: string;
    theaterName: string;
    date: string;
    time: string;
    revenue: number;
    totalSeats: number;
    bookedSeats: number;
    availableSeats: number;
    price: number;
    screen: string;
    posterUrl: string;
  }[]>([]);
  const [historicalRevenueData, setHistoricalRevenueData] = useState<{
    date: string;
    showtimeRevenue: {
      date: string;
      totalRevenue: number;
      totalSeats: number;
      bookedSeats: number;
      availableSeats: number;
      showtimes: number;
    }[];
    movieRevenue: {
      date: string;
      movieId: string;
      title: string;
      revenue: number;
      totalSeats: number;
      bookedSeats: number;
      availableSeats: number;
      posterUrl: string;
    }[];
  }[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [historyView, setHistoryView] = useState<'showtimes' | 'movies'>('showtimes');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  
  // Date range state for ticket sales
  const [startDate, setStartDate] = useState<Date | undefined>(new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)); // 14 days ago
  const [endDate, setEndDate] = useState<Date | undefined>(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)); // 14 days ahead
  const [datePickerOpen, setDatePickerOpen] = useState<boolean>(false);
  const [movieDatePickerOpen, setMovieDatePickerOpen] = useState<boolean>(false);
  const [showtimeDatePickerOpen, setShowtimeDatePickerOpen] = useState<boolean>(false);

  // Colors for charts
  const COLORS = ['#9b87f5', '#7E69AB', '#6E59A5', '#d3d3ff', '#b5b4ff'];
  
  // Format currency in Indian Rupees
  const formatCurrency = (value: number) => {
    return `₹${value.toLocaleString('en-IN')}`;
  };

  // Function to fetch daily ticket sales data
  const fetchDailyTicketSales = async () => {
    try {
      if (!startDate || !endDate) return;
      
      const formattedStartDate = format(startDate, 'yyyy-MM-dd');
      const formattedEndDate = format(endDate, 'yyyy-MM-dd');
      
      const ticketSalesData = await adminDashboardAPI.getDailyTicketSales({
        startDate: formattedStartDate,
        endDate: formattedEndDate
      });
      
      setDailyTicketSales(ticketSalesData || []);
    } catch (err) {
      console.error('Error fetching daily ticket sales data:', err);
      
      // Fallback mock data for daily ticket sales
      const mockData = [];
      const currentDate = new Date();
      
      // Generate 30 days of mock data (15 days before and 15 days after today)
      for (let i = -15; i < 15; i++) {
        const date = new Date(currentDate);
        date.setDate(currentDate.getDate() + i);
        const formattedDate = format(date, 'yyyy-MM-dd');
        
        // Weekend days have higher ticket sales
        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
        const baseTickets = isWeekend ? 180 : 80;
        
        // Future dates have more available tickets
        const isFuture = i >= 0;
        const multiplier = isFuture ? 1.5 : 1;
        
        // Add some randomness
        const tickets = Math.floor(baseTickets * multiplier * (0.7 + Math.random() * 0.6));
        
        // Price is higher for days with more tickets sold
        const price = 150 + (tickets > 150 ? 50 : 0);
        
        mockData.push({
          date: formattedDate,
          tickets,
          price
        });
      }
      
      setDailyTicketSales(mockData);
    }
  };

  // Function to fetch movie revenue data
  const fetchMovieRevenueData = async () => {
    try {
      if (!startDate || !endDate) return;
      
      const formattedStartDate = format(startDate, 'yyyy-MM-dd');
      const formattedEndDate = format(endDate, 'yyyy-MM-dd');
      
      const movieData = await adminDashboardAPI.getMovieRevenue({
        startDate: formattedStartDate,
        endDate: formattedEndDate
      });
      
      setMovieRevenueData(movieData || []);
    } catch (err) {
      console.error('Error fetching movie revenue data:', err);
      
      // Fallback mock data for movie revenue
      const mockMovieData = [
        {
          id: '1',
          title: 'Interstellar',
          revenue: 1250000,
          totalSeats: 5000,
          bookedSeats: 4200,
          availableSeats: 800,
          releaseDate: '2025-04-15',
          endDate: '2025-06-15',
          posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'
        },
        {
          id: '2',
          title: 'Inception',
          revenue: 980000,
          totalSeats: 4500,
          bookedSeats: 3800,
          availableSeats: 700,
          releaseDate: '2025-03-10',
          endDate: '2025-05-20',
          posterUrl: 'https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg'
        },
        {
          id: '3',
          title: 'The Dark Knight',
          revenue: 850000,
          totalSeats: 4000,
          bookedSeats: 3200,
          availableSeats: 800,
          releaseDate: '2025-05-01',
          endDate: '2025-07-01',
          posterUrl: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg'
        },
        {
          id: '4',
          title: 'Dune',
          revenue: 720000,
          totalSeats: 3800,
          bookedSeats: 2900,
          availableSeats: 900,
          releaseDate: '2025-04-20',
          endDate: '2025-06-25',
          posterUrl: 'https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg'
        },
        {
          id: '5',
          title: 'Pulp Fiction',
          revenue: 650000,
          totalSeats: 3500,
          bookedSeats: 2600,
          availableSeats: 900,
          releaseDate: '2025-03-25',
          endDate: '2025-05-30',
          posterUrl: 'https://image.tmdb.org/t/p/w500/fIE3lAGcZDV1G6XM5KmuWnNsPp1.jpg'
        }
      ];
      
      setMovieRevenueData(mockMovieData);
    }
  };
  
  // Function to fetch historical revenue data
  const fetchHistoricalRevenueData = async () => {
    try {
      const historicalData = await adminDashboardAPI.getHistoricalRevenue();
      setHistoricalRevenueData(historicalData || []);
      
      // Store the data in localStorage for persistence
      localStorage.setItem('filmflex_historical_revenue', JSON.stringify(historicalData));
    } catch (err) {
      console.error('Error fetching historical revenue data:', err);
      
      // Try to load from localStorage if API fails
      const storedData = localStorage.getItem('filmflex_historical_revenue');
      if (storedData) {
        try {
          setHistoricalRevenueData(JSON.parse(storedData));
        } catch (parseErr) {
          console.error('Error parsing stored historical data:', parseErr);
        }
      }
    }
  };

  // Function to fetch showtime revenue data
  const fetchShowtimeRevenueData = async () => {
    try {
      if (!selectedDate) return;
      
      const formattedDate = format(selectedDate, 'yyyy-MM-dd');
      
      const showtimeData = await adminDashboardAPI.getShowtimeRevenue({
        startDate: formattedDate,
        endDate: formattedDate
      });
      
      setShowtimeRevenueData(showtimeData || []);
      
      // Store today's data in the historical record
      if (format(selectedDate, 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')) {
        // Calculate summary data for today
        const totalRevenue = showtimeData.reduce((sum, item) => sum + item.revenue, 0);
        const totalSeats = showtimeData.reduce((sum, item) => sum + item.totalSeats, 0);
        const bookedSeats = showtimeData.reduce((sum, item) => sum + item.bookedSeats, 0);
        const availableSeats = totalSeats - bookedSeats;
        
        // Create a new historical entry for today
        const todayData = {
          date: formattedDate,
          showtimeRevenue: [
            {
              date: formattedDate,
              totalRevenue,
              totalSeats,
              bookedSeats,
              availableSeats,
              showtimes: showtimeData.length
            }
          ],
          movieRevenue: []
        };
        
        // Group by movie to create movie revenue entries
        const movieMap = new Map();
        showtimeData.forEach(showtime => {
          if (!movieMap.has(showtime.movieId)) {
            movieMap.set(showtime.movieId, {
              date: formattedDate,
              movieId: showtime.movieId,
              title: showtime.movieTitle,
              revenue: 0,
              totalSeats: 0,
              bookedSeats: 0,
              availableSeats: 0,
              posterUrl: showtime.posterUrl
            });
          }
          
          const movieData = movieMap.get(showtime.movieId);
          movieData.revenue += showtime.revenue;
          movieData.totalSeats += showtime.totalSeats;
          movieData.bookedSeats += showtime.bookedSeats;
          movieData.availableSeats += showtime.availableSeats;
        });
        
        todayData.movieRevenue = Array.from(movieMap.values());
        
        // Update historical data with today's data
        setHistoricalRevenueData(prev => {
          // Remove today's entry if it exists
          const filtered = prev.filter(item => item.date !== formattedDate);
          // Add the new entry
          return [...filtered, todayData];
        });
        
        // Update localStorage
        setTimeout(() => {
          const updatedData = JSON.stringify([...historicalRevenueData.filter(item => item.date !== formattedDate), todayData]);
          localStorage.setItem('filmflex_historical_revenue', updatedData);
        }, 500);
      }
    } catch (err) {
      console.error('Error fetching showtime revenue data:', err);
      
      // Fallback mock data for showtime revenue
      const mockShowtimeData = [
        {
          id: '1',
          movieId: '1',
          movieTitle: 'Interstellar',
          theaterId: 't1',
          theaterName: 'FilmFlex Plaza',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '10:00 AM',
          revenue: 42500,
          totalSeats: 120,
          bookedSeats: 85,
          availableSeats: 35,
          price: 500,
          screen: 'IMAX',
          posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'
        },
        {
          id: '2',
          movieId: '1',
          movieTitle: 'Interstellar',
          theaterId: 't1',
          theaterName: 'FilmFlex Plaza',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '1:30 PM',
          revenue: 38000,
          totalSeats: 120,
          bookedSeats: 76,
          availableSeats: 44,
          price: 500,
          screen: 'IMAX',
          posterUrl: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg'
        },
        {
          id: '3',
          movieId: '2',
          movieTitle: 'Inception',
          theaterId: 't2',
          theaterName: 'CineWorld Complex',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '11:15 AM',
          revenue: 32400,
          totalSeats: 90,
          bookedSeats: 72,
          availableSeats: 18,
          price: 450,
          screen: 'Standard',
          posterUrl: 'https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg'
        },
        {
          id: '4',
          movieId: '3',
          movieTitle: 'The Dark Knight',
          theaterId: 't3',
          theaterName: 'Silver Screen Cinemas',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '4:45 PM',
          revenue: 28800,
          totalSeats: 80,
          bookedSeats: 64,
          availableSeats: 16,
          price: 450,
          screen: 'Dolby',
          posterUrl: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg'
        },
        {
          id: '5',
          movieId: '4',
          movieTitle: 'Dune',
          theaterId: 't1',
          theaterName: 'FilmFlex Plaza',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '7:30 PM',
          revenue: 45000,
          totalSeats: 100,
          bookedSeats: 90,
          availableSeats: 10,
          price: 500,
          screen: 'Premium',
          posterUrl: 'https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg'
        },
        {
          id: '6',
          movieId: '5',
          movieTitle: 'Pulp Fiction',
          theaterId: 't4',
          theaterName: 'Retro Picture House',
          date: format(selectedDate || new Date(), 'yyyy-MM-dd'),
          time: '8:00 PM',
          revenue: 22500,
          totalSeats: 75,
          bookedSeats: 50,
          availableSeats: 25,
          price: 450,
          screen: 'Standard',
          posterUrl: 'https://image.tmdb.org/t/p/w500/fIE3lAGcZDV1G6XM5KmuWnNsPp1.jpg'
        }
      ];
      
      setShowtimeRevenueData(mockShowtimeData);
    }
  };

  // Load historical data from localStorage on component mount
  useEffect(() => {
    const storedData = localStorage.getItem('filmflex_historical_revenue');
    if (storedData) {
      try {
        setHistoricalRevenueData(JSON.parse(storedData));
      } catch (err) {
        console.error('Error parsing stored historical data:', err);
      }
    }
  }, []);

  // Fetch data from backend
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        
        // Fetch monthly revenue data
        const monthlyRevenueData = await adminDashboardAPI.getMonthlyRevenue();
        setRevenueData(monthlyRevenueData);
        
        // Fetch top movies data
        const topMovies = await adminDashboardAPI.getTopMovies();
        const formattedTopMovies = topMovies.map((movie: any) => ({
          name: movie.title,
          tickets: parseInt(movie.bookings),
        }));
        setTopMoviesData(formattedTopMovies);
        
        // Fetch theater occupancy data
        const theaterOccupancy = await adminDashboardAPI.getTheaterOccupancy();
        setTheaterData(theaterOccupancy);
        
        // Fetch audience demographics data
        const demographics = await adminDashboardAPI.getAudienceDemographics();
        setDemographicsData(demographics);
        
        // Fetch weekly booking trends
        const weeklyData = await adminDashboardAPI.getWeeklyTrends();
        setWeeklyTrends(weeklyData);
        
        // Fetch daily ticket sales data
        await fetchDailyTicketSales();
        
        // Fetch movie revenue data
        await fetchMovieRevenueData();
        
        // Fetch showtime revenue data
        await fetchShowtimeRevenueData();
        
        // Fetch historical revenue data
        await fetchHistoricalRevenueData();
        
        setLoading(false);
      } catch (err) {
        console.error('Error fetching analytics data:', err);
        setError('Failed to load analytics data. Please try again later.');
        setLoading(false);
        
        // Fallback to mock data if API fails
        setRevenueData([
          { month: 'Jan', revenue: 1240000 },
          { month: 'Feb', revenue: 1480000 },
          { month: 'Mar', revenue: 1820000 },
          { month: 'Apr', revenue: 1710000 },
          { month: 'May', revenue: 1930000 },
          { month: 'Jun', revenue: 2350000 },
          { month: 'Jul', revenue: 2580000 },
          { month: 'Aug', revenue: 2190000 },
          { month: 'Sep', revenue: 2030000 },
          { month: 'Oct', revenue: 2470000 },
          { month: 'Nov', revenue: 2640000 },
          { month: 'Dec', revenue: 3210000 },
        ]);
        
        setTopMoviesData([
          { name: 'Interstellar', tickets: 1854 },
          { name: 'Inception', tickets: 1456 },
          { name: 'Dune', tickets: 1245 },
          { name: 'The Dark Knight', tickets: 876 },
          { name: 'Pulp Fiction', tickets: 654 },
        ]);
        
        setTheaterData([
          { name: 'FilmFlex Plaza', value: 85 },
          { name: 'CineWorld Complex', value: 72 },
          { name: 'Silver Screen Cinemas', value: 68 },
          { name: 'Retro Picture House', value: 63 },
          { name: 'IMAX Experience', value: 91 },
        ]);
        
        setDemographicsData([
          { name: '18-24', value: 32 },
          { name: '25-34', value: 38 },
          { name: '35-44', value: 15 },
          { name: '45-54', value: 8 },
          { name: '55+', value: 7 },
        ]);
        
        setWeeklyTrends([
          { day: 'Mon', tickets: 124 },
          { day: 'Tue', tickets: 85 },
          { day: 'Wed', tickets: 90 },
          { day: 'Thu', tickets: 135 },
          { day: 'Fri', tickets: 210 },
          { day: 'Sat', tickets: 290 },
          { day: 'Sun', tickets: 250 },
        ]);
      }
    };
    
    fetchData();
  }, []);
  
  // Refetch daily ticket sales and movie revenue when date range changes
  useEffect(() => {
    fetchDailyTicketSales();
    fetchMovieRevenueData();
  }, [startDate, endDate]);
  
  // Refetch showtime revenue when selected date changes
  useEffect(() => {
    fetchShowtimeRevenueData();
  }, [selectedDate]);

  // Show loading state
  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="flex flex-col items-center">
          <div className="w-12 h-12 border-4 border-t-transparent border-primary border-solid rounded-full animate-spin"></div>
          <p className="mt-4 text-sm text-gray-400">Loading analytics data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-white">Analytics Dashboard</h1>
      
      {error && (
        <div className="bg-red-500/20 text-red-500 p-4 rounded-md mb-4">
          {error}
        </div>
      )}
      
      {/* Revenue Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
        {/* Daily Ticket Sales */}
        <Card className="bg-filmflex-dark border-white/10 col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center justify-between">
              <div>
                <CardTitle className="text-lg font-medium text-white">
                  Daily Ticket Sales
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Number of tickets sold per day (helps determine optimal pricing)
                </CardDescription>
              </div>
              <div className="mt-4 md:mt-0 flex items-center space-x-2">
                <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="bg-filmflex-dark border-white/20 text-white hover:bg-filmflex-dark/80">
                      {startDate && endDate ? (
                        <>
                          {format(startDate, 'MMM dd, yyyy')} - {format(endDate, 'MMM dd, yyyy')}
                        </>
                      ) : (
                        "Select date range"
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 bg-filmflex-dark border-white/20" align="end">
                    <div className="flex flex-col sm:flex-row p-2 gap-2">
                      <div>
                        <div className="text-white mb-2 text-center">Start Date</div>
                        <Calendar
                          mode="single"
                          selected={startDate}
                          onSelect={setStartDate}
                          className="bg-filmflex-dark text-white"
                        />
                      </div>
                      <div>
                        <div className="text-white mb-2 text-center">End Date</div>
                        <Calendar
                          mode="single"
                          selected={endDate}
                          onSelect={setEndDate}
                          className="bg-filmflex-dark text-white"
                        />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyTicketSales}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis 
                    dataKey="date" 
                    stroke="#999" 
                    tickFormatter={(value) => {
                      const date = new Date(value);
                      return format(date, 'MMM dd');
                    }}
                  />
                  <YAxis stroke="#999" />
                  <Tooltip
                    formatter={(value: any, name: string) => {
                      if (name === 'tickets') return [value, 'Tickets Sold'];
                      if (name === 'price') return [formatCurrency(value), 'Ticket Price'];
                      return [value, name];
                    }}
                    labelFormatter={(label) => {
                      const date = new Date(label);
                      return format(date, 'MMMM dd, yyyy');
                    }}
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Bar dataKey="tickets" fill="#9b87f5" name="Tickets Sold" />
                  <Bar dataKey="price" fill="#4CAF50" name="Ticket Price" />
                  <Legend />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        {/* Showtime Revenue and Seat Availability */}
        <Card className="bg-filmflex-dark border-white/10 col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center justify-between">
              <div>
                <CardTitle className="text-lg font-medium text-white">
                  Showtime Revenue & Seat Availability
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Revenue collected per showtime with remaining seats for the selected day
                </CardDescription>
              </div>
              <div className="mt-4 md:mt-0 flex items-center space-x-2">
                <Popover open={showtimeDatePickerOpen} onOpenChange={setShowtimeDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="bg-filmflex-dark border-white/20 text-white hover:bg-filmflex-dark/80">
                      {selectedDate ? (
                        format(selectedDate, 'MMMM dd, yyyy')
                      ) : (
                        "Select date"
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 bg-filmflex-dark border-white/20" align="end">
                    <Calendar
                      mode="single"
                      selected={selectedDate}
                      onSelect={setSelectedDate}
                      className="bg-filmflex-dark text-white"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {showtimeRevenueData.map((showtime) => (
                <div key={showtime.id} className="bg-filmflex-dark/50 rounded-lg p-4 border border-white/10">
                  <div className="flex items-start space-x-4">
                    <div className="w-20 h-30 overflow-hidden rounded-md flex-shrink-0">
                      <img 
                        src={showtime.posterUrl} 
                        alt={showtime.movieTitle} 
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start">
                        <h3 className="text-white font-medium text-lg mb-1">{showtime.movieTitle}</h3>
                        <span className="bg-purple-900/60 text-purple-200 px-2 py-1 rounded text-xs">
                          {showtime.time}
                        </span>
                      </div>
                      <div className="text-gray-400 text-sm mb-2">
                        {showtime.theaterName} • {showtime.screen}
                      </div>
                      <div className="flex justify-between items-center mb-2">
                        <div className="text-white font-semibold text-xl">
                          {formatCurrency(showtime.revenue)}
                        </div>
                        <div className="text-yellow-500 text-sm">
                          {formatCurrency(showtime.price)} per ticket
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-sm">
                        <div>
                          <div className="text-gray-400">Total Seats</div>
                          <div className="text-white">{showtime.totalSeats}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">Booked</div>
                          <div className="text-green-500">{showtime.bookedSeats}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">Available</div>
                          <div className="text-yellow-500">{showtime.availableSeats}</div>
                        </div>
                      </div>
                      <div className="mt-2 w-full bg-gray-700 rounded-full h-2.5">
                        <div 
                          className="bg-green-500 h-2.5 rounded-full" 
                          style={{ width: `${(showtime.bookedSeats / showtime.totalSeats) * 100}%` }}
                        ></div>
                      </div>
                      <div className="mt-1 text-xs text-gray-400 text-right">
                        {Math.round((showtime.bookedSeats / showtime.totalSeats) * 100)}% Booked
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        
        {/* Movie Revenue and Seat Availability */}
        <Card className="bg-filmflex-dark border-white/10 col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center justify-between">
              <div>
                <CardTitle className="text-lg font-medium text-white">
                  Movie Revenue & Seat Availability
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Revenue collected by individual movies with seat availability information
                </CardDescription>
              </div>
              <div className="mt-4 md:mt-0 flex items-center space-x-2">
                <Popover open={movieDatePickerOpen} onOpenChange={setMovieDatePickerOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="bg-filmflex-dark border-white/20 text-white hover:bg-filmflex-dark/80">
                      {startDate && endDate ? (
                        <>
                          {format(startDate, 'MMM dd, yyyy')} - {format(endDate, 'MMM dd, yyyy')}
                        </>
                      ) : (
                        "Select date range"
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 bg-filmflex-dark border-white/20" align="end">
                    <div className="flex flex-col sm:flex-row p-2 gap-2">
                      <div>
                        <div className="text-white mb-2 text-center">Start Date</div>
                        <Calendar
                          mode="single"
                          selected={startDate}
                          onSelect={setStartDate}
                          className="bg-filmflex-dark text-white"
                        />
                      </div>
                      <div>
                        <div className="text-white mb-2 text-center">End Date</div>
                        <Calendar
                          mode="single"
                          selected={endDate}
                          onSelect={setEndDate}
                          className="bg-filmflex-dark text-white"
                        />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {movieRevenueData.map((movie) => (
                <div key={movie.id} className="bg-filmflex-dark/50 rounded-lg p-4 border border-white/10">
                  <div className="flex items-start space-x-4">
                    <div className="w-20 h-30 overflow-hidden rounded-md flex-shrink-0">
                      <img 
                        src={movie.posterUrl} 
                        alt={movie.title} 
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-white font-medium text-lg mb-1">{movie.title}</h3>
                      <div className="text-gray-400 text-sm mb-2">
                        {format(new Date(movie.releaseDate), 'MMM dd, yyyy')} - {format(new Date(movie.endDate), 'MMM dd, yyyy')}
                      </div>
                      <div className="text-white font-semibold text-xl mb-2">
                        {formatCurrency(movie.revenue)}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-sm">
                        <div>
                          <div className="text-gray-400">Total Seats</div>
                          <div className="text-white">{movie.totalSeats}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">Booked</div>
                          <div className="text-green-500">{movie.bookedSeats}</div>
                        </div>
                        <div>
                          <div className="text-gray-400">Available</div>
                          <div className="text-yellow-500">{movie.availableSeats}</div>
                        </div>
                      </div>
                      <div className="mt-2 w-full bg-gray-700 rounded-full h-2.5">
                        <div 
                          className="bg-green-500 h-2.5 rounded-full" 
                          style={{ width: `${(movie.bookedSeats / movie.totalSeats) * 100}%` }}
                        ></div>
                      </div>
                      <div className="mt-1 text-xs text-gray-400 text-right">
                        {Math.round((movie.bookedSeats / movie.totalSeats) * 100)}% Booked
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        
        {/* Historical Revenue Data */}
        <Card className="bg-filmflex-dark border-white/10 col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center justify-between">
              <div>
                <CardTitle className="text-lg font-medium text-white">
                  Historical Revenue & Seat Availability
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Daily revenue and seat data stored for historical analysis
                </CardDescription>
              </div>
              <div className="mt-4 md:mt-0 flex items-center space-x-2">
                <Button 
                  variant={historyView === 'showtimes' ? 'default' : 'outline'} 
                  className={historyView === 'showtimes' ? 'bg-purple-700' : 'bg-filmflex-dark border-white/20 text-white'}
                  onClick={() => setHistoryView('showtimes')}
                >
                  Showtimes
                </Button>
                <Button 
                  variant={historyView === 'movies' ? 'default' : 'outline'} 
                  className={historyView === 'movies' ? 'bg-purple-700' : 'bg-filmflex-dark border-white/20 text-white'}
                  onClick={() => setHistoryView('movies')}
                >
                  Movies
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {historicalRevenueData.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                No historical data available yet. Data will be collected and stored as you use the system.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Chart for historical data */}
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={historicalRevenueData.map(item => ({
                        date: item.date,
                        revenue: historyView === 'showtimes' 
                          ? (item.showtimeRevenue[0]?.totalRevenue || 0) 
                          : item.movieRevenue.reduce((sum, movie) => sum + movie.revenue, 0),
                        bookedSeats: historyView === 'showtimes'
                          ? (item.showtimeRevenue[0]?.bookedSeats || 0)
                          : item.movieRevenue.reduce((sum, movie) => sum + movie.bookedSeats, 0),
                        availableSeats: historyView === 'showtimes'
                          ? (item.showtimeRevenue[0]?.availableSeats || 0)
                          : item.movieRevenue.reduce((sum, movie) => sum + movie.availableSeats, 0)
                      })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                      <XAxis 
                        dataKey="date" 
                        stroke="#999"
                        tickFormatter={(value) => {
                          const date = new Date(value);
                          return format(date, 'MMM dd');
                        }}
                      />
                      <YAxis yAxisId="left" stroke="#9b87f5" tickFormatter={formatCurrency} />
                      <YAxis yAxisId="right" orientation="right" stroke="#4CAF50" />
                      <Tooltip
                        formatter={(value: any, name: string) => {
                          if (name === 'revenue') return [formatCurrency(value), 'Revenue'];
                          if (name === 'bookedSeats') return [value, 'Booked Seats'];
                          if (name === 'availableSeats') return [value, 'Available Seats'];
                          return [value, name];
                        }}
                        labelFormatter={(label) => {
                          const date = new Date(label);
                          return format(date, 'MMMM dd, yyyy');
                        }}
                        contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                        labelStyle={{ color: '#fff' }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="revenue" 
                        stroke="#9b87f5" 
                        strokeWidth={2} 
                        yAxisId="left"
                        dot={{ r: 4 }} 
                        activeDot={{ r: 6 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="bookedSeats" 
                        stroke="#4CAF50" 
                        strokeWidth={2} 
                        yAxisId="right"
                        dot={{ r: 4 }} 
                      />
                      <Line 
                        type="monotone" 
                        dataKey="availableSeats" 
                        stroke="#FFC107" 
                        strokeWidth={2} 
                        yAxisId="right"
                        dot={{ r: 4 }} 
                      />
                      <Legend />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                
                {/* Table for historical data */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-gray-700">
                        <th className="py-2 px-4 text-left text-gray-400">Date</th>
                        <th className="py-2 px-4 text-left text-gray-400">Revenue</th>
                        {historyView === 'showtimes' ? (
                          <>
                            <th className="py-2 px-4 text-left text-gray-400">Showtimes</th>
                            <th className="py-2 px-4 text-left text-gray-400">Total Seats</th>
                          </>
                        ) : (
                          <>
                            <th className="py-2 px-4 text-left text-gray-400">Movies</th>
                            <th className="py-2 px-4 text-left text-gray-400">Top Movie</th>
                          </>
                        )}
                        <th className="py-2 px-4 text-left text-gray-400">Booked Seats</th>
                        <th className="py-2 px-4 text-left text-gray-400">Available Seats</th>
                        <th className="py-2 px-4 text-left text-gray-400">Booking %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historicalRevenueData
                        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                        .map((item) => {
                          // Calculate summary data based on view type
                          const totalRevenue = historyView === 'showtimes'
                            ? (item.showtimeRevenue[0]?.totalRevenue || 0)
                            : item.movieRevenue.reduce((sum, movie) => sum + movie.revenue, 0);
                            
                          const totalSeats = historyView === 'showtimes'
                            ? (item.showtimeRevenue[0]?.totalSeats || 0)
                            : item.movieRevenue.reduce((sum, movie) => sum + movie.totalSeats, 0);
                            
                          const bookedSeats = historyView === 'showtimes'
                            ? (item.showtimeRevenue[0]?.bookedSeats || 0)
                            : item.movieRevenue.reduce((sum, movie) => sum + movie.bookedSeats, 0);
                            
                          const availableSeats = historyView === 'showtimes'
                            ? (item.showtimeRevenue[0]?.availableSeats || 0)
                            : item.movieRevenue.reduce((sum, movie) => sum + movie.availableSeats, 0);
                            
                          const bookingPercentage = totalSeats > 0 ? Math.round((bookedSeats / totalSeats) * 100) : 0;
                          
                          // Get top movie for movie view
                          let topMovie = { title: 'N/A', revenue: 0 };
                          if (historyView === 'movies' && item.movieRevenue.length > 0) {
                            topMovie = item.movieRevenue.reduce((max, movie) => 
                              movie.revenue > max.revenue ? { title: movie.title, revenue: movie.revenue } : max, 
                              { title: '', revenue: 0 }
                            );
                          }
                          
                          return (
                            <tr key={item.date} className="border-b border-gray-800 hover:bg-filmflex-dark/50">
                              <td className="py-3 px-4 text-white">{format(new Date(item.date), 'MMM dd, yyyy')}</td>
                              <td className="py-3 px-4 text-white font-semibold">{formatCurrency(totalRevenue)}</td>
                              {historyView === 'showtimes' ? (
                                <>
                                  <td className="py-3 px-4 text-white">{item.showtimeRevenue[0]?.showtimes || 0}</td>
                                  <td className="py-3 px-4 text-white">{totalSeats}</td>
                                </>
                              ) : (
                                <>
                                  <td className="py-3 px-4 text-white">{item.movieRevenue.length}</td>
                                  <td className="py-3 px-4 text-white">{topMovie.title} ({formatCurrency(topMovie.revenue)})</td>
                                </>
                              )}
                              <td className="py-3 px-4 text-green-500">{bookedSeats}</td>
                              <td className="py-3 px-4 text-yellow-500">{availableSeats}</td>
                              <td className="py-3 px-4">
                                <div className="flex items-center">
                                  <div className="w-16 bg-gray-700 rounded-full h-2.5 mr-2">
                                    <div 
                                      className="bg-green-500 h-2.5 rounded-full" 
                                      style={{ width: `${bookingPercentage}%` }}
                                    ></div>
                                  </div>
                                  <span className="text-gray-400">{bookingPercentage}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Monthly Revenue */}
        <Card className="bg-filmflex-dark border-white/10 col-span-1 md:col-span-2 lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Monthly Revenue
            </CardTitle>
            <CardDescription className="text-gray-400">
              Revenue trends over the past year
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={revenueData}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis dataKey="month" stroke="#999" />
                  <YAxis stroke="#999" tickFormatter={formatCurrency} />
                  <Tooltip
                    formatter={(value: any) => [formatCurrency(value), 'Revenue']}
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Bar dataKey="revenue" fill="#9b87f5" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {[
          { title: "Total Revenue", value: "₹20,625,500", change: "+24%", color: "bg-green-500/20 text-green-500" },
          { title: "Tickets Sold", value: "28,645", change: "+12%", color: "bg-blue-500/20 text-blue-500" },
          { title: "Active Users", value: "14,532", change: "+18%", color: "bg-purple-500/20 text-purple-500" },
          { title: "Avg. Booking Value", value: "₹1,805.25", change: "+5%", color: "bg-yellow-500/20 text-yellow-500" },
        ].map((stat, index) => (
          <Card key={index} className="bg-filmflex-dark border-white/10">
            <CardContent className="p-6">
              <div className="text-gray-400 text-sm">{stat.title}</div>
              <div className="text-white text-2xl font-bold mt-2">{stat.value}</div>
              <div className={`${stat.color} text-xs px-2 py-1 rounded-full w-fit mt-2`}>
                {stat.change} from last month
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      
      {/* Charts & Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Top Movies */}
        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Top Movies
            </CardTitle>
            <CardDescription className="text-gray-400">
              Movies with highest ticket sales
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topMoviesData}
                  layout="vertical"
                  margin={{ top: 5, right: 30, left: 80, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis type="number" stroke="#999" />
                  <YAxis dataKey="name" type="category" stroke="#999" width={80} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Bar dataKey="tickets" fill="#7E69AB" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        {/* Theater Occupancy */}
        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Theater Occupancy Rate (%)
            </CardTitle>
            <CardDescription className="text-gray-400">
              Average seat occupancy by theater
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={theaterData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={110}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  >
                    {theaterData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any) => [`${value}%`, 'Occupancy Rate']}
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        {/* Audience Demographics */}
        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Audience Demographics
            </CardTitle>
            <CardDescription className="text-gray-400">
              Age distribution of customers
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={demographicsData}
                    cx="50%"
                    cy="50%"
                    outerRadius={110}
                    fill="#8884d8"
                    dataKey="value"
                    label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  >
                    {demographicsData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any) => [`${value}%`, 'Percentage']}
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        
        {/* Daily Trends */}
        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Weekly Booking Trends
            </CardTitle>
            <CardDescription className="text-gray-400">
              Ticket bookings by day of week
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={weeklyTrends}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <XAxis dataKey="day" stroke="#999" />
                  <YAxis stroke="#999" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1A1F2C', border: '1px solid #333' }}
                    labelStyle={{ color: '#fff' }}
                  />
                  <Line type="monotone" dataKey="tickets" stroke="#9b87f5" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Analytics;
