
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lazy, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import LiveQuerySync from "@/components/LiveQuerySync";
import PageLoader from "@/components/PageLoader";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainLayout from "./components/layout/MainLayout";
// The admin shell is its own chunk too: customers never download it.
const AdminLayout = lazy(() => import("./components/layout/AdminLayout"));
import { AuthProvider } from "./contexts/AuthContext";
import { AdminProvider } from "./contexts/AdminContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";

// Pages load on demand: each route is its own chunk, and the admin pages never
// download for customers.
// User Pages
const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/auth/Login"));
const Register = lazy(() => import("./pages/auth/Register"));
const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
const MovieDetails = lazy(() => import("./pages/movies/MovieDetails"));
const SeatSelection = lazy(() => import("./pages/movies/SeatSelection"));
const Checkout = lazy(() => import("./pages/movies/Checkout"));
const Confirmation = lazy(() => import("./pages/movies/Confirmation"));
const BookingReturn = lazy(() => import("./pages/movies/BookingReturn"));
const Profile = lazy(() => import("./pages/profile/Profile"));
const Logout = lazy(() => import("./pages/auth/Logout"));

// New Pages
const Movies = lazy(() => import("./pages/movies/Movies"));
const Theaters = lazy(() => import("./pages/theaters/Theaters"));
const TheaterDetails = lazy(() => import("./pages/theaters/TheaterDetails"));
const Help = lazy(() => import("./pages/help/Help"));
const FAQ = lazy(() => import("./pages/faq/FAQ"));
const Contact = lazy(() => import("./pages/contact/Contact"));
const Terms = lazy(() => import("./pages/terms/Terms"));
const Offers = lazy(() => import("./pages/offers/Offers"));
const Showtimes = lazy(() => import("./pages/showtimes/Showtimes"));

// Admin Pages
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const ManageMovies = lazy(() => import("./pages/admin/ManageMovies"));
const ManageTheaters = lazy(() => import("./pages/admin/ManageTheaters"));
const ManageShowtimes = lazy(() => import("./pages/admin/ManageShowtimes"));
const Analytics = lazy(() => import("./pages/admin/Analytics"));
const Settings = lazy(() => import("./pages/admin/Settings"));

const NotFound = lazy(() => import("./pages/NotFound"));

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <AdminProvider>
          <LiveQuerySync />
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Suspense fallback={<PageLoader fullScreen />}>
            <Routes>
              {/* Auth Routes - Not Protected */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/logout" element={<Logout />} />

              {/* User Routes - Protected by authentication */}
              <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                <Route path="/" element={<Index />} />
                <Route path="/movies" element={<Movies />} />
                <Route path="/movies/:id" element={<MovieDetails />} />
                <Route path="/movies/:id/booking" element={<SeatSelection />} />
                <Route path="/movies/:id/checkout" element={<Checkout />} />
                <Route path="/confirmation/:id" element={<Confirmation />} />
                <Route path="/booking/return" element={<BookingReturn />} />
                <Route path="/theaters" element={<Theaters />} />
                <Route path="/theaters/:id" element={<TheaterDetails />} />
                <Route path="/showtimes" element={<Showtimes />} />
                <Route path="/offers" element={<Offers />} />
                <Route path="/help" element={<Help />} />
                <Route path="/faq" element={<FAQ />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/profile" element={<Profile />} />
              </Route>

              {/* Admin Routes */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="movies" element={<ManageMovies />} />
                <Route path="theaters" element={<ManageTheaters />} />
                <Route path="showtimes" element={<ManageShowtimes />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="settings" element={<Settings />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </BrowserRouter>
        </AdminProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
