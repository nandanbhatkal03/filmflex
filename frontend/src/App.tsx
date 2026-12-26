
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import NotFound from "./pages/NotFound";
import MainLayout from "./components/layout/MainLayout";
import AdminLayout from "./components/layout/AdminLayout";
import { AuthProvider } from "./contexts/AuthContext";
import { AdminProvider } from "./contexts/AdminContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";

// User Pages
import Index from "./pages/Index";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import MovieDetails from "./pages/movies/MovieDetails";
import SeatSelection from "./pages/movies/SeatSelection";
import Checkout from "./pages/movies/Checkout";
import Confirmation from "./pages/movies/Confirmation";
import BookingReturn from "./pages/movies/BookingReturn";
import Profile from "./pages/profile/Profile";
import Logout from "./pages/auth/Logout";

// New Pages
import Movies from "./pages/movies/Movies";
import Theaters from "./pages/theaters/Theaters";
import TheaterDetails from "./pages/theaters/TheaterDetails";
import Help from "./pages/help/Help";
import FAQ from "./pages/faq/FAQ";
import Contact from "./pages/contact/Contact";
import Terms from "./pages/terms/Terms";
import Offers from "./pages/offers/Offers";
import Showtimes from "./pages/showtimes/Showtimes";

// Admin Pages
import Dashboard from "./pages/admin/Dashboard";
import ManageMovies from "./pages/admin/ManageMovies";
import ManageTheaters from "./pages/admin/ManageTheaters";
import ManageShowtimes from "./pages/admin/ManageShowtimes";
import Analytics from "./pages/admin/Analytics";
import Settings from "./pages/admin/Settings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <AdminProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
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
          </BrowserRouter>
        </AdminProvider>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
