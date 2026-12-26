
import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  BarChart3,
  Calendar,
  Film,
  Ticket,
  TrendingUp,
  Users,
  PlayIcon
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { adminDashboardAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
import { useToast } from "@/components/ui/use-toast";

const Dashboard: React.FC = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any[]>([]);
  const [revenueData, setRevenueData] = useState<any[]>([]);
  const [genreData, setGenreData] = useState<any[]>([]);
  const [topMovies, setTopMovies] = useState<any[]>([]);

  // Define colors for the pie chart
  const COLORS = ["#FF6B6B", "#4ECDC4", "#FFD166", "#F4A261", "#6B5B95", "#88D8B0"];

  // Map icons to stats
  const iconMap: { [key: string]: React.ElementType } = {
    'Total Bookings': Ticket,
    'Revenue': TrendingUp,
    'Active Movies': Film,
    'Users': Users
  };

  // Function to fetch dashboard data
  const fetchDashboardData = async (quiet = false) => {
    try {
      if (!quiet) setLoading(true);
      
      // Fetch stats with error handling
      try {
        const statsData = await adminDashboardAPI.getStats();
        if (statsData && statsData.stats) {
          // Add icon to each stat based on title
          const statsWithIcons = statsData.stats.map((stat: any) => ({
            ...stat,
            icon: iconMap[stat.title] || Users
          }));
          setStats(statsWithIcons);
        } else {
          console.error('Invalid stats data format');
          setStats([]);
        }
      } catch (statsError) {
        console.error('Error fetching stats:', statsError);
        setStats([]);
      }
      
      // Fetch revenue data with error handling
      try {
        const revenueResponse = await adminDashboardAPI.getRevenueData();
        if (revenueResponse) {
          setRevenueData(revenueResponse);
        } else {
          setRevenueData([]);
        }
      } catch (revenueError) {
        console.error('Error fetching revenue data:', revenueError);
        setRevenueData([]);
      }
      
      // Fetch genre data with error handling
      try {
        const genreResponse = await adminDashboardAPI.getGenreData();
        if (genreResponse) {
          setGenreData(genreResponse);
        } else {
          setGenreData([]);
        }
      } catch (genreError) {
        console.error('Error fetching genre data:', genreError);
        setGenreData([]);
      }
      
      // Fetch top movies with error handling
      try {
        const topMoviesResponse = await adminDashboardAPI.getTopMovies();
        if (topMoviesResponse) {
          setTopMovies(topMoviesResponse);
        } else {
          setTopMovies([]);
        }
      } catch (moviesError) {
        console.error('Error fetching top movies:', moviesError);
        setTopMovies([]);
      }
      
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      if (quiet) return;
      toast({
        title: "Error",
        description: "Failed to load dashboard data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };
  
  // Bookings, cancellations and catalog changes refresh the figures live.
  const { tick, isLiveUpdate } = useLiveRefresh(["stats", "movie", "theater", "showtime"]);
  useEffect(() => {
    fetchDashboardData(isLiveUpdate());
  }, [toast, tick]);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-green-400 mr-3" title="Figures update automatically when bookings change">
            <span className="h-2 w-2 rounded-full bg-green-400 animate-pulse" />
            Live
          </span>
          <Calendar className="h-4 w-4 text-gray-400" />
          <span className="text-sm text-gray-400">
            {new Date().toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
            })}
          </span>
        </div>
      </div>
      
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-filmflex-primary"></div>
        </div>
      ) : stats.length === 0 && revenueData.length === 0 && genreData.length === 0 && topMovies.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="text-red-500 mb-4">Failed to load dashboard data</div>
          <button 
            onClick={() => fetchDashboardData()}
            className="px-4 py-2 bg-filmflex-primary text-white rounded-md hover:bg-filmflex-primary/80 transition-colors"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, index) => (
          <Card key={index} className="bg-filmflex-dark border-white/10">
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start">
                <CardTitle className="text-lg font-medium text-white">
                  {stat.title}
                </CardTitle>
                <div className="p-2 rounded-md bg-filmflex-primary/20 text-filmflex-primary">
                  <stat.icon className="h-5 w-5" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{stat.value}</div>
              <p
                className={`text-xs ${
                  stat.positive ? "text-green-500" : "text-red-500"
                } flex items-center mt-1`}
              >
                {stat.change}
              </p>
            </CardContent>
          </Card>
        ))}
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Revenue (Last 7 Days)
            </CardTitle>
            <CardDescription className="text-gray-400">
              Daily revenue from ticket sales
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" stroke="#9CA3AF" />
                  <YAxis stroke="#9CA3AF" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1F2937",
                      border: "none",
                      borderRadius: "8px",
                      color: "#F9FAFB",
                    }}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="#DC2626"
                    radius={[4, 4, 0, 0]}
                    name="Revenue (₹)"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-filmflex-dark border-white/10">
          <CardHeader>
            <CardTitle className="text-lg font-medium text-white">
              Movies by Genre
            </CardTitle>
            <CardDescription className="text-gray-400">
              Distribution of movie bookings by genre
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={genreData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                    label={({
                      name,
                      percent,
                    }: {
                      name: string;
                      percent: number;
                    }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  >
                    {genreData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => `${value} movies`}
                    contentStyle={{
                      backgroundColor: "#1F2937",
                      border: "none",
                      borderRadius: "8px",
                      color: "#F9FAFB",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
          </div>

          {/* Top Movies */}
          <Card className="bg-filmflex-dark border-white/10">
        <CardHeader>
          <CardTitle className="text-lg font-medium text-white">
            Top Performing Movies
          </CardTitle>
          <CardDescription className="text-gray-400">
            Movies with highest revenue this month
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {topMovies.map((movie, index) => (
              <div
                key={index}
                className="flex items-center gap-4 p-3 rounded-lg border border-white/10 bg-filmflex-secondary/20"
              >
                <div className="w-12 h-16 rounded overflow-hidden shrink-0">
                  <img
                    src={movie.poster}
                    alt={movie.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-medium truncate">
                    {movie.title}
                  </h3>
                  <div className="flex items-center text-sm text-gray-400 mt-1">
                    <Ticket className="h-3 w-3 mr-1" />
                    {movie.bookings} Bookings
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-filmflex-primary font-medium">
                    {movie.revenue}
                  </div>
                  <div className="text-xs text-gray-400">Revenue</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      </>
      )}
    </div>
  );
};

export default Dashboard;
