
import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapPin, Search, Star, Theater, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { theatersAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";

// Theater interface
interface Theater {
  _id: string;
  name: string;
  location: string;
  imageUrl: string;
  rating: number;
  features: string[];
  description: string;
  distance: string;
  screens: number;
  totalSeats: number;
  status: string;
  amenities: string[];
}

const TheaterCard: React.FC<{
  theater: Theater;
  view: "grid" | "list";
}> = ({ theater, view }) => {
  if (view === "grid") {
    return (
      <div className="bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10 hover:border-filmflex-primary/50 transition-all duration-300">
        <div className="relative h-48">
          <img
            src={theater.imageUrl || "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c"}
            alt={theater.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-2 right-2">
            <Badge className="bg-filmflex-primary/90">
              <Star className="h-3 w-3 mr-1 fill-current" /> {theater.rating}
            </Badge>
          </div>
        </div>
        
        <div className="p-4">
          <h3 className="text-lg font-semibold text-white mb-1">{theater.name}</h3>
          <div className="flex items-center text-gray-400 text-sm mb-3">
            <MapPin className="h-3 w-3 mr-1" /> {theater.location}
          </div>
          
          <div className="flex flex-wrap gap-1 mb-4">
            {theater.features.slice(0, 3).map((feature, i) => (
              <Badge key={i} variant="outline" className="text-xs">
                {feature}
              </Badge>
            ))}
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-xs text-gray-400">{theater.distance}</span>
            <Button size="sm" className="bg-filmflex-primary hover:bg-filmflex-primary/90" asChild>
              <Link to={`/theaters/${theater._id}`}>View Details</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10 hover:border-filmflex-primary/50 transition-all duration-300">
      <div className="flex flex-col md:flex-row">
        <div className="md:w-1/4 h-48 md:h-auto">
          <img
            src={theater.imageUrl || "https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c"}
            alt={theater.name}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-6 flex-1">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="text-xl font-semibold text-white mb-1">{theater.name}</h3>
              <div className="flex items-center text-gray-400 text-sm mb-2">
                <MapPin className="h-3 w-3 mr-1" /> {theater.location}
                <span className="mx-2">•</span>
                <span>{theater.distance}</span>
              </div>
            </div>
            <Badge className="bg-filmflex-primary/90">
              <Star className="h-3 w-3 mr-1 fill-current" /> {theater.rating}
            </Badge>
          </div>
          
          <p className="text-gray-300 mb-4 line-clamp-2">{theater.description}</p>
          
          <div className="flex flex-wrap gap-2 mb-4">
            {theater.features.map((feature, i) => (
              <Badge key={i} variant="outline" className="text-xs">
                {feature}
              </Badge>
            ))}
          </div>
          
          <div className="flex gap-2">
            <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90" size="sm" asChild>
              <Link to={`/theaters/${theater._id}`}>View Details</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to={`/theaters/${theater._id}#showtimes`}>See Showtimes</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

const Theaters: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [theaters, setTheaters] = useState<Theater[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { tick, isLiveUpdate } = useLiveRefresh(["theater"]);
  
  // Fetch theaters from API
  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchTheaters = async () => {
      try {
        if (!quiet) setLoading(true);
        const data = await theatersAPI.getAll({ status: 'active' });
        setTheaters(data);
        setError("");
      } catch (err) {
        console.error("Error fetching theaters:", err);
        if (!quiet) setError("Failed to load theaters. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchTheaters();
  }, [tick]);
  
  // Filter theaters based on search query
  const filteredTheaters = theaters.filter(theater =>
    theater.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    theater.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (theater.features && theater.features.some(feature => feature.toLowerCase().includes(searchQuery.toLowerCase())))
  );

  return (
    <div className="max-w-6xl mx-auto py-8">
      <h1 className="text-3xl font-bold text-white mb-2">Our Theaters</h1>
      <p className="text-gray-400 mb-6">Find a FilmFlex theater near you with the features you love.</p>
      
      <div className="flex flex-col md:flex-row justify-between gap-4 mb-8">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-2.5 h-5 w-5 text-gray-500" />
          <Input 
            placeholder="Search theaters by name, location, or features..."
            className="pl-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <Tabs defaultValue="grid" className="w-[200px]" onValueChange={(v) => setView(v as "grid" | "list")}>
          <TabsList>
            <TabsTrigger value="grid">Grid</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-filmflex-primary" />
          <span className="ml-2 text-white">Loading theaters...</span>
        </div>
      ) : error ? (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">Error</h3>
          <p className="text-gray-400">{error}</p>
        </div>
      ) : filteredTheaters.length > 0 ? (
        view === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTheaters.map((theater) => (
              <TheaterCard key={theater._id} theater={theater} view="grid" />
            ))}
          </div>
        ) : (
          <div className="space-y-6">
            {filteredTheaters.map((theater) => (
              <TheaterCard key={theater._id} theater={theater} view="list" />
            ))}
          </div>
        )
      ) : (
        <div className="bg-filmflex-dark/60 rounded-lg p-8 border border-white/10 text-center">
          <h3 className="text-xl font-medium text-white mb-2">No theaters found</h3>
          <p className="text-gray-400">Try adjusting your search criteria.</p>
        </div>
      )}
      
      <div className="mt-12 bg-filmflex-dark/60 rounded-lg overflow-hidden border border-white/10">
        <div className="relative h-64">
          <img 
            src="https://images.unsplash.com/photo-1509281373149-e957c6296406" 
            alt="Theater Map" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 to-transparent"></div>
          <div className="absolute inset-0 flex flex-col justify-center p-8 md:max-w-xl">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">Find Theaters Near You</h2>
            <p className="text-gray-300 mb-6">
              Use our interactive map to find FilmFlex theaters in your area and explore their amenities.
            </p>
            <div>
              <Button className="bg-filmflex-primary hover:bg-filmflex-primary/90">
                <MapPin className="mr-2 h-4 w-4" /> Open Map View
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Theaters;
