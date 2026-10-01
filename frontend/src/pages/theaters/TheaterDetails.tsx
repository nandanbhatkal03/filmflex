
import React, { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { 
  MapPin, 
  Clock, 
  PhoneCall, 
  Mail, 
  Globe, 
  Calendar,
  Star,
  Film,
  Loader2
} from "lucide-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { format } from "date-fns";
import { theatersAPI } from "@/utils/api";

// Theater and Showtime interfaces
interface Theater {
  _id: string;
  name: string;
  location: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  heroImageUrl?: string;
  imageUrl?: string;
  rating: number;
  features?: string[];
  description: string;
  distance?: string;
  screens: number;
  totalSeats: number;
  established?: string;
  openHours: {
    weekday: string;
    weekend: string;
  };
  amenities: string[];
  status: string;
}

interface MovieShowtime {
  movie: {
    _id: string;
    title: string;
    posterUrl: string;
    duration: number;
    genre: string[];
    rating: number;
  };
  times: {
    id: string;
    time: string;
    screen: string;
    price: number;
  }[];
}

// Mock theater data for fallback
const theaterData = [
  {
    id: "1",
    name: "Miraj Cinemas: Geetanjali Theaters",
    location: "Karwar, Uttara Kannada",
    image: "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c",
    heroImage: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba",
    description: "Our flagship theater with modern screens and state-of-the-art technology. Featuring IMAX laser projection and Dolby Atmos sound.",
    rating: 4.5,
    screens: 8,
    totalSeats: 1600,
    amenities: ["IMAX", "Dolby Atmos", "Recliner Seats", "Parking", "Food Court", "Wheelchair Accessible"],
    openHours: {
      weekday: "10:00 AM - 11:30 PM",
      weekend: "9:00 AM - 1:00 AM"
    },
    phone: "+91 8382-226677",
    email: "info@mirajcinemas.com",
    website: "www.mirajcinemas.co.in",
    address: "Geetanjali Complex, College Road, Karwar, Uttara Kannada, Karnataka 581301",
    showtimes: [
      { 
        movie: "Interstellar", 
        poster: "https://m.media-amazon.com/images/M/MV5BZjdkOTU3MDktN2IxOS00OGEyLWFmMjktY2FiMmZkNWIyODZiXkEyXkFqcGdeQXVyMTMxODk2OTU@._V1_.jpg",
        times: ["10:30 AM", "2:15 PM", "6:00 PM", "9:30 PM"],
        screen: "IMAX"
      },
      { 
        movie: "Inception", 
        poster: "https://m.media-amazon.com/images/M/MV5BMjAxMzY3NjcxNF5BMl5BanBnXkFtZTcwNTI5OTM0Mw@@._V1_.jpg",
        times: ["11:00 AM", "3:30 PM", "7:15 PM", "10:45 PM"],
        screen: "Standard"
      },
      { 
        movie: "The Dark Knight", 
        poster: "https://m.media-amazon.com/images/M/MV5BMTMxNTMwODM0NF5BMl5BanBnXkFtZTcwODAyMTk2Mw@@._V1_.jpg",
        times: ["12:30 PM", "4:00 PM", "8:00 PM"],
        screen: "Dolby"
      }
    ]
  },
  {
    id: "2",
    name: "Arjun Theaters",
    location: "Karwar, Uttara Kannada",
    image: "https://images.unsplash.com/photo-1594822631406-6afdfd35338c",
    heroImage: "https://images.unsplash.com/photo-1536440136628-849c177e76a1",
    description: "Luxury cinema experience with dedicated VIP lounge and premium food service. Features giant screens and comfortable seating.",
    rating: 4.7,
    screens: 6,
    totalSeats: 1200,
    amenities: ["Premium Sound", "VIP Lounge", "Concessions", "Parking", "Game Zone", "Wheelchair Accessible"],
    openHours: {
      weekday: "11:00 AM - 11:00 PM",
      weekend: "10:00 AM - 12:30 AM"
    },
    phone: "+91 8382-224455",
    email: "contact@arjuntheaters.com",
    website: "www.arjuntheaters.com",
    address: "MG Road, Near Bus Stand, Karwar, Uttara Kannada, Karnataka 581301",
    showtimes: [
      { 
        movie: "Dune", 
        poster: "https://m.media-amazon.com/images/M/MV5BN2FjNmEyNWMtYzM0ZS00NjIyLTg5YzYtYThlMGVjNzE1OGViXkEyXkFqcGdeQXVyMTkxNjUyNQ@@._V1_FMjpg_UX1000_.jpg",
        times: ["10:15 AM", "1:45 PM", "5:30 PM", "9:00 PM"],
        screen: "Premium"
      },
      { 
        movie: "Pulp Fiction", 
        poster: "https://m.media-amazon.com/images/M/MV5BNGNhMDIzZTUtNTBlZi00MTRlLWFjM2ItYzViMjE3YzI5MjljXkEyXkFqcGdeQXVyNzkwMjQ5NzM@._V1_.jpg",
        times: ["11:30 AM", "3:15 PM", "7:00 PM", "10:30 PM"],
        screen: "Standard"
      },
      { 
        movie: "The Matrix", 
        poster: "https://m.media-amazon.com/images/M/MV5BNzQzOTk3OTAtNDQ0Zi00ZTVkLWI0MTEtMDllZjNkYzNjNTc4L2ltYWdlXkEyXkFqcGdeQXVyNjU0OTQ0OTY@._V1_.jpg",
        times: ["12:00 PM", "4:30 PM", "8:15 PM"],
        screen: "Dolby"
      }
    ]
  }
];

const TheaterDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [theater, setTheater] = useState<Theater | null>(null);
  const [showtimes, setShowtimes] = useState<MovieShowtime[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [date, setDate] = useState<Date>(new Date());
  
  // Get hash from URL to auto-select the showtimes tab
  useEffect(() => {
    if (window.location.hash === "#showtimes") {
      setActiveTab("showtimes");
    }
  }, []);
  
  // Fetch theater details
  useEffect(() => {
    const fetchTheaterDetails = async () => {
      if (!id) return;
      
      try {
        setLoading(true);
        const theaterData = await theatersAPI.getById(id);
        setTheater(theaterData);
        setError("");
        
        // Fetch showtimes for this theater
        if (date) {
          const formattedDate = format(date, 'yyyy-MM-dd');
          const showtimeData = await theatersAPI.getShowtimes(id, { date: formattedDate });
          setShowtimes(showtimeData);
        }
      } catch (err) {
        console.error("Error fetching theater details:", err);
        setError("Failed to load theater details. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchTheaterDetails();
  }, [id, date]);
  
  // Handle navigation to booking page
  const handleBooking = (showtimeId: string) => {
    navigate(`/booking/${showtimeId}`);
  };
  
  // Fallback to mock data if API fails
  if (!theater && !loading && !error) {
    const mockTheater = theaterData.find(t => t.id === id);
    if (mockTheater) {
      console.log("Using mock theater data as fallback");
    }
  }
  
  // Show loading state
  if (loading) {
    return (
      <div className="container mx-auto py-20 flex justify-center items-center">
        <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary" />
        <span className="ml-2 text-white">Loading theater details...</span>
      </div>
    );
  }
  
  // Show error state
  if (error || !theater) {
    return (
      <div className="container mx-auto py-10">
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">Theater not found</h3>
          <p className="text-gray-400">{error || "The theater you are looking for does not exist."}</p>
          <Button className="mt-4" asChild>
            <Link to="/theaters">Back to Theaters</Link>
          </Button>
        </div>
      </div>
    );
  }
  
  return (
    <div className="space-y-8">
      {/* Theater Hero */}
      <section className="relative h-[400px] rounded-xl overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={theater.heroImageUrl || theater.imageUrl || "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba"}
            alt={theater.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-filmflex-secondary via-filmflex-secondary/80 to-transparent"></div>
        </div>
        
        <div className="absolute bottom-0 left-0 right-0 p-8">
          <div className="flex flex-col md:flex-row gap-8 items-end">
            <div className="relative h-[300px] md:h-[400px] rounded-xl overflow-hidden mb-6">
              <img
                src={theater.heroImageUrl || theater.imageUrl || "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba"}
                alt={theater.name}
                className="w-full h-full object-cover"
              />
            </div>
            
            <div className="flex-1">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h1 className="text-3xl font-bold text-white mb-2">{theater.name}</h1>
                  <div className="flex items-center text-gray-300 gap-2 mb-2">
                    <MapPin className="h-4 w-4" />
                    <span>{theater.location}</span>
                    <span className="mx-2">•</span>
                    <div className="flex items-center">
                      <Star className="h-4 w-4 text-yellow-500 fill-current mr-1" />
                      <span>{theater.rating}/5</span>
                    </div>
                  </div>
                </div>
                <div>
                  <Button className="mt-2" variant="outline" size="sm" asChild>
                    <Link to={`/booking?theaterId=${theater._id}`}>
                      Book Tickets
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      
      {/* Tabs */}
      <Tabs defaultValue="overview" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="showtimes">Showtimes</TabsTrigger>
          <TabsTrigger value="amenities">Amenities</TabsTrigger>
          <TabsTrigger value="info">Contact & Info</TabsTrigger>
        </TabsList>
        
        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">About {theater.name}</h2>
            <p className="text-gray-300 mb-6">{theater.description}</p>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-filmflex-secondary/20 p-4 rounded-lg border border-white/10">
                <h3 className="text-lg font-medium text-white mb-2">Screens</h3>
                <div className="flex items-center">
                  <Film className="h-5 w-5 mr-2 text-filmflex-primary" />
                  <span className="text-gray-300">{theater.screens} screens</span>
                </div>
              </div>
              
              <div className="bg-filmflex-secondary/20 p-4 rounded-lg border border-white/10">
                <h3 className="text-lg font-medium text-white mb-2">Seating Capacity</h3>
                <div className="flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2 text-filmflex-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 8h12M6 12h12M6 16h8" />
                  </svg>
                  <span className="text-gray-300">{theater.totalSeats} seats</span>
                </div>
              </div>
              
              <div className="bg-filmflex-secondary/20 p-4 rounded-lg border border-white/10">
                <h3 className="text-lg font-medium text-white mb-2">Rating</h3>
                <div className="flex items-center">
                  <Star className="h-5 w-5 mr-2 text-yellow-400" />
                  <span className="text-gray-300">{theater.rating} / 5</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">Today's Showtimes</h2>
            
            <div className="space-y-8">
              {showtimes.length > 0 ? (
                showtimes.map((item, index) => (
                <Link 
                  key={index} 
                  to={`/movies/${item.movie._id}`}
                  className="block group"
                >
                  <div className="aspect-[2/3] rounded-lg overflow-hidden mb-2 relative">
                    <img 
                      src={item.movie.posterUrl} 
                      alt={item.movie.title} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-3">
                      <span className="text-white text-sm font-medium">View Details</span>
                    </div>
                  </div>
                  <h3 className="text-white text-sm font-medium truncate">{item.movie.title}</h3>
                </Link>
              ))) : (
                <div className="text-center py-6">
                  <p className="text-gray-400">No showtimes available for today. Please check back later.</p>
                </div>
              )}
            </div>
          </div>
        </TabsContent>
        
        {/* Showtimes Tab */}
        <TabsContent value="showtimes" className="space-y-6">
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">Today's Showtimes</h2>
            
            <div className="space-y-8">
              {showtimes.map((showtime, index) => (
                <div key={index} className="flex flex-col md:flex-row gap-4 mb-6 pb-6 border-b border-white/10 last:border-b-0 last:mb-0 last:pb-0">
                  <div className="w-full md:w-1/4 lg:w-1/5">
                    <div className="aspect-[2/3] rounded-lg overflow-hidden">
                      <img 
                        src={showtime.movie.posterUrl} 
                        alt={showtime.movie.title} 
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="text-lg font-semibold text-white mb-1">{showtime.movie.title}</h3>
                        <Badge variant="outline" className="mb-3">
                          Screen {showtime.times[0].screen}
                        </Badge>
                      </div>
                      <Button variant="ghost" size="sm" className="text-filmflex-primary" asChild>
                        <Link to={`/movies/${showtime.movie._id}/booking?theater=${theater._id}&showtime=${showtime.times[0].time}&date=${new Date().toISOString().split('T')[0]}`}>
                          Movie Details
                        </Link>
                      </Button>
                    </div>
                    
                    <div className="flex flex-wrap gap-2">
                      {showtime.times.map((time, timeIndex) => (
                        <Button 
                          key={timeIndex} 
                          variant="outline" 
                          size="sm"
                          onClick={() => handleBooking(time.id)}
                        >
                          {time.time}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="mt-6 flex justify-center">
              <Button variant="outline" asChild>
                <Link to={`/showtimes?theater=${theater._id}`}>
                  <Calendar className="mr-2 h-4 w-4" />
                  View Full Schedule
                </Link>
              </Button>
            </div>
          </div>
        </TabsContent>
        
        {/* Amenities Tab */}
        <TabsContent value="amenities" className="space-y-6">
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">Theater Amenities</h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {theater.amenities && theater.amenities.map((amenity, index) => (
                <Card key={index} className="bg-filmflex-secondary/20 border border-white/10 p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-filmflex-primary/20 flex items-center justify-center">
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-filmflex-primary">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <path d="m9 11 3 3L22 4" />
                      </svg>
                    </div>
                    <span className="text-white">{amenity}</span>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>
        
        {/* Contact & Info Tab */}
        <TabsContent value="info" className="space-y-6">
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">Contact Information</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-gray-400 mb-1 text-sm">Address</h3>
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-filmflex-primary mt-0.5" />
                    <span className="text-white">{theater.address}</span>
                  </div>
                </div>
                
                <div>
                  <h3 className="text-gray-400 mb-1 text-sm">Opening Hours</h3>
                  <div className="flex items-start gap-3">
                    <Clock className="h-5 w-5 text-filmflex-primary mt-0.5" />
                    <div className="text-white">
                      <div className="mb-1">Monday - Friday: {theater.openHours.weekday}</div>
                      <div>Saturday - Sunday: {theater.openHours.weekend}</div>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="space-y-4">
                <div>
                  <h3 className="text-gray-400 mb-1 text-sm">Phone</h3>
                  <div className="flex items-center gap-3">
                    <PhoneCall className="h-5 w-5 text-filmflex-primary" />
                    <a href={`tel:${theater.phone}`} className="text-white hover:text-filmflex-primary transition-colors">
                      {theater.phone}
                    </a>
                  </div>
                </div>
                
                <div>
                  <h3 className="text-gray-400 mb-1 text-sm">Email</h3>
                  <div className="flex items-center gap-3">
                    <Mail className="h-5 w-5 text-filmflex-primary" />
                    <a href={`mailto:${theater.email}`} className="text-white hover:text-filmflex-primary transition-colors">
                      {theater.email}
                    </a>
                  </div>
                </div>
                
                <div>
                  <h3 className="text-gray-400 mb-1 text-sm">Website</h3>
                  <div className="flex items-center gap-3">
                    <Globe className="h-5 w-5 text-filmflex-primary" />
                    <a href={`https://${theater.website}`} target="_blank" rel="noopener noreferrer" className="text-white hover:text-filmflex-primary transition-colors">
                      {theater.website}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-filmflex-dark/60 p-6 rounded-lg border border-white/10">
            <h2 className="text-xl font-bold text-white mb-6">Location</h2>
            
            <div className="aspect-video rounded-lg overflow-hidden bg-filmflex-secondary/20 flex items-center justify-center">
              <div className="text-center p-4">
                <MapPin className="h-12 w-12 text-filmflex-primary mx-auto mb-4" />
                <p className="text-white mb-2">Map integration will be available soon.</p>
                <p className="text-gray-400">{theater.address}</p>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default TheaterDetails;
