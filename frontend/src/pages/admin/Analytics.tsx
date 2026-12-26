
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
import { adminDashboardAPI, apiErrorMessage } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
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
  const [summaryStats, setSummaryStats] = useState<{ title: string; value: string; change: string; positive: boolean }[]>([]);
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

  // All figures come from the API. On failure a section is left empty and an
  // error is shown; nothing is invented or cached in the browser.
  const reportError = (section: string, err: unknown) => {
    console.error(`Error fetching ${section}:`, err);
    setError(`Some analytics could not be loaded (${section}): ${apiErrorMessage(err)}`);
  };

  const fetchDailyTicketSales = async () => {
    if (!startDate || !endDate) return;
    try {
      const data = await adminDashboardAPI.getDailyTicketSales({
        startDate: format(startDate, 'yyyy-MM-dd'),
        endDate: format(endDate, 'yyyy-MM-dd'),
      });
      setDailyTicketSales(data || []);
    } catch (err) {
      setDailyTicketSales([]);
      reportError('daily ticket sales', err);
    }
  };

  const fetchMovieRevenueData = async () => {
    if (!startDate || !endDate) return;
    try {
      const data = await adminDashboardAPI.getMovieRevenue({
        startDate: format(startDate, 'yyyy-MM-dd'),
        endDate: format(endDate, 'yyyy-MM-dd'),
      });
      setMovieRevenueData(data || []);
    } catch (err) {
      setMovieRevenueData([]);
      reportError('movie revenue', err);
    }
  };

  const fetchHistoricalRevenueData = async () => {
    try {
      const data = await adminDashboardAPI.getHistoricalRevenue();
      setHistoricalRevenueData(data || []);
    } catch (err) {
      setHistoricalRevenueData([]);
      reportError('historical revenue', err);
    }
  };

  const fetchShowtimeRevenueData = async () => {
    if (!selectedDate) return;
    try {
      const day = format(selectedDate, 'yyyy-MM-dd');
      const data = await adminDashboardAPI.getShowtimeRevenue({ startDate: day, endDate: day });
      setShowtimeRevenueData(data || []);
    } catch (err) {
      setShowtimeRevenueData([]);
      reportError('showtime revenue', err);
    }
  };

  const { tick, isLiveUpdate } = useLiveRefresh(["stats", "movie", "theater", "showtime"], 1500);

  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchData = async () => {
      if (!quiet) setLoading(true);
      setError(null);
      const [monthly, topMovies, occupancy, demographics, weekly, stats] = await Promise.allSettled([
        adminDashboardAPI.getMonthlyRevenue(),
        adminDashboardAPI.getTopMovies(),
        adminDashboardAPI.getTheaterOccupancy(),
        adminDashboardAPI.getAudienceDemographics(),
        adminDashboardAPI.getWeeklyTrends(),
        adminDashboardAPI.getStats(),
      ]);
      if (stats.status === 'fulfilled') setSummaryStats(stats.value?.stats || []);
      else reportError('summary', stats.reason);

      if (monthly.status === 'fulfilled') setRevenueData(monthly.value || []);
      else reportError('monthly revenue', monthly.reason);

      if (topMovies.status === 'fulfilled') {
        setTopMoviesData((topMovies.value || []).map((movie: any) => ({
          name: movie.title,
          tickets: Number(movie.bookings) || 0,
        })));
      } else reportError('top movies', topMovies.reason);

      if (occupancy.status === 'fulfilled') setTheaterData(occupancy.value || []);
      else reportError('theater occupancy', occupancy.reason);

      if (demographics.status === 'fulfilled') setDemographicsData(demographics.value || []);
      else reportError('audience demographics', demographics.reason);

      if (weekly.status === 'fulfilled') setWeeklyTrends(weekly.value || []);
      else reportError('weekly trends', weekly.reason);

      await fetchHistoricalRevenueData();
      setLoading(false);
    };

    fetchData();
  }, [tick]);

  // Refetch daily ticket sales and movie revenue when date range changes
  useEffect(() => {
    fetchDailyTicketSales();
    fetchMovieRevenueData();
  }, [startDate, endDate, tick]);
  
  // Refetch showtime revenue when selected date changes
  useEffect(() => {
    fetchShowtimeRevenueData();
  }, [selectedDate, tick]);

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
                  Daily revenue and seat totals from confirmed bookings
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
                No confirmed bookings yet, so there is no revenue history to show.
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
        {summaryStats.length === 0 && (
          <div className="text-sm text-gray-400 md:col-span-4">Summary figures are unavailable.</div>
        )}
        {summaryStats.map((stat, index) => (
          <Card key={index} className="bg-filmflex-dark border-white/10">
            <CardContent className="p-6">
              <div className="text-gray-400 text-sm">{stat.title}</div>
              <div className="text-white text-2xl font-bold mt-2">{stat.value}</div>
              <div className={`${stat.positive ? "bg-green-500/20 text-green-500" : "bg-red-500/20 text-red-500"} text-xs px-2 py-1 rounded-full w-fit mt-2`}>
                {stat.change}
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
