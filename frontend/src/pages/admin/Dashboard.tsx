
import React from "react";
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
import { useDashboard } from "@/hooks/queries";
import { qk } from "@/hooks/query-keys";
import { useQueryClient } from "@tanstack/react-query";

const Dashboard: React.FC = () => {

  // Define colors for the pie chart
  const COLORS = ["#FF6B6B", "#4ECDC4", "#FFD166", "#F4A261", "#6B5B95", "#88D8B0"];

  // Map icons to stats
  const iconMap: { [key: string]: React.ElementType } = {
    'Total Bookings': Ticket,
    'Revenue': TrendingUp,
    'Active Movies': Film,
    'Users': Users
  };

  // Four independent figures, loaded in parallel; one failing leaves the others shown.
  // Bookings, cancellations and catalog changes refresh them live (LiveQuerySync).
  const queryClient = useQueryClient();
  const statsQuery = useDashboard('stats', adminDashboardAPI.getStats);
  const revenueQuery = useDashboard('revenue', adminDashboardAPI.getRevenueData);
  const genreQuery = useDashboard('genres', adminDashboardAPI.getGenreData);
  const topMoviesQuery = useDashboard('top-movies', adminDashboardAPI.getTopMovies);
  const loading = [statsQuery, revenueQuery, genreQuery, topMoviesQuery].some((q) => q.isPending);
  const stats = ((statsQuery.data as any)?.stats ?? []).map((stat: any) => ({ ...stat, icon: iconMap[stat.title] || Users }));
  const revenueData: any[] = (revenueQuery.data as any[]) ?? [];
  const genreData: any[] = (genreQuery.data as any[]) ?? [];
  const topMovies: any[] = (topMoviesQuery.data as any[]) ?? [];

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
            onClick={() => queryClient.invalidateQueries({ queryKey: qk.admin.all })}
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
                <div className="p-2 rounded-md bg-filmflex-primary/20 text-filmflex-primary-text">
                  <stat.icon className="h-5 w-5" />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{stat.value}</div>
              <p
                className={`text-xs ${
                  stat.positive ? "text-green-400" : "text-red-500"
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
                        aria-label={`${entry.name}: ${entry.value} movies`}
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
                  <div className="text-filmflex-primary-text font-medium">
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
