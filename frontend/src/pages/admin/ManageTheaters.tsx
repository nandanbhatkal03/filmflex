import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { 
  Search,
  Filter,
  Edit,
  Trash,
  Plus,
  Users,
  MapPin,
  Calendar,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import TheaterDialog from "@/components/admin/dialogs/TheaterDialog";
import DeleteConfirmationDialog from "@/components/admin/dialogs/DeleteConfirmationDialog";
import { TheaterFormData } from "@/components/admin/forms/TheaterForm";
import { adminTheatersAPI, authAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";

interface Theater {
  _id: string;
  name: string;
  location: string;
  screens: number;
  totalSeats: number;
  basePrice?: number;
  status: "active" | "maintenance" | "closed";
  description?: string;
  amenities?: string[];
  established?: string;
  rating?: number;
  features?: string[];
  imageUrl?: string;
  heroImageUrl?: string;
  openHours?: {
    weekday: string;
    weekend: string;
  };
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  distance?: string;
  createdAt?: string;
  updatedAt?: string;
}

const ManageTheaters: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedTheater, setSelectedTheater] = useState<Theater | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [theaters, setTheaters] = useState<Theater[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const { tick, isLiveUpdate } = useLiveRefresh(["theater"]);
  
  // Fetch theaters from the backend
  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchTheaters = async () => {
      try {
        if (!quiet) setIsLoading(true);
        
        // The admin session cookie is HttpOnly; the stored admin profile says whether one exists (the API re-checks).
        const adminSession = authAPI.getCurrentAdmin();
        if (!adminSession) {
          setError("You must be logged in as an admin to view this page.");
          toast.error("Authentication required");
          return;
        }
        
        const data = await adminTheatersAPI.getAll();
        if (Array.isArray(data)) {
          setTheaters(data);
          setError("");
        } else {
          setTheaters([]);
          setError("Invalid data format received from server");
        }
      } catch (err: any) {
        console.error("Error fetching theaters:", err);
        if (quiet) return; // keep the list shown; the next update will retry
        if (err?.response?.status === 401) {
          setError("You are not authorized to view this page. Please log in as an admin.");
          toast.error("Authentication failed");
        } else {
          setError("Failed to load theaters. Please try again.");
          toast.error("Failed to load theaters");
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchTheaters();
  }, [tick]);
  
  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-500/20 text-green-500';
      case 'maintenance':
        return 'bg-yellow-500/20 text-yellow-500';
      case 'closed':
        return 'bg-red-500/20 text-red-500';
      default:
        return 'bg-gray-500/20 text-gray-500';
    }
  };
  
  const filteredTheaters = theaters.filter(theater => 
    theater.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    theater.location.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleAddTheater = async (data: TheaterFormData) => {
    try {
      setIsSubmitting(true);
      
      // Prepare the data for the API
      const theaterData = {
        name: data.name,
        location: data.location,
        screens: parseInt(data.screens),
        totalSeats: parseInt(data.capacity),
        basePrice: parseInt(data.basePrice),
        status: data.status,
        description: data.description || 'A modern cinema experience',
        amenities: data.amenities || ['Parking', 'Food Court', 'Dolby Sound'],
      };
      
      // Call the API to create a new theater
      await adminTheatersAPI.create(theaterData);
      
      // Refresh the theaters list
      const updatedTheaters = await adminTheatersAPI.getAll();
      setTheaters(updatedTheaters);
      
      // Close the dialog and show a success message
      setIsAddDialogOpen(false);
      toast.success("Theater added successfully!");
    } catch (error) {
      console.error("Error adding theater:", error);
      toast.error("Failed to add theater");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditTheater = async (data: TheaterFormData) => {
    try {
      setIsSubmitting(true);
      
      if (selectedTheater) {
        // Prepare the data for the API
        const theaterData = {
          name: data.name,
          location: data.location,
          screens: parseInt(data.screens),
          totalSeats: parseInt(data.capacity),
          basePrice: parseInt(data.basePrice),
          status: data.status,
          description: data.description || selectedTheater.description || 'A modern cinema experience',
          amenities: data.amenities || selectedTheater.amenities || ['Parking', 'Food Court', 'Dolby Sound'],
        };
        
        // Call the API to update the theater
        await adminTheatersAPI.update(selectedTheater._id, theaterData);
        
        // Refresh the theaters list
        const updatedTheaters = await adminTheatersAPI.getAll();
        setTheaters(updatedTheaters);
        
        // Close the dialog and show a success message
        setIsEditDialogOpen(false);
        setSelectedTheater(null);
        toast.success("Theater updated successfully!");
      }
    } catch (error: any) {
      console.error("Error updating theater:", error);
      toast.error("Failed to update theater");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTheater = async () => {
    try {
      setIsSubmitting(true);
      
      if (selectedTheater) {
        // Call the API to delete the theater
        await adminTheatersAPI.delete(selectedTheater._id);
        
        // Refresh the theaters list
        const updatedTheaters = await adminTheatersAPI.getAll();
        setTheaters(updatedTheaters);
        
        // Close the dialog and show a success message
        setIsDeleteDialogOpen(false);
        setSelectedTheater(null);
        toast.success("Theater deleted successfully!");
      }
    } catch (error) {
      console.error("Error deleting theater:", error);
      toast.error("Failed to delete theater");
    } finally {
      setIsSubmitting(false);
    }
  };
  
  return (
    <div className="container mx-auto py-10 space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Manage Theaters</h1>
        <Button onClick={() => setIsAddDialogOpen(true)} disabled={isLoading}>
          <Plus className="mr-2 h-4 w-4" />
          Add Theater
        </Button>
      </div>
      
      <Card className="bg-filmflex-dark border-white/10">
        <CardHeader className="pb-3">
          {error && (
            <div className="bg-red-500/20 border border-red-500 text-white p-4 rounded-md mb-6">
              <p className="flex items-center">
                <AlertTriangle className="h-4 w-4 mr-2" />
                {error}
              </p>
            </div>
          )}
          <CardTitle className="text-lg font-medium text-white">
            Theaters
          </CardTitle>
          <CardDescription className="text-gray-400">
            Manage all your theater locations here
          </CardDescription>
        </CardHeader>
        
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input
                placeholder="Search theaters..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-filmflex-secondary/50"
              />
            </div>
            
            <Button variant="outline" className="w-full sm:w-auto">
              <Filter className="mr-2 h-4 w-4" />
              Filter
            </Button>
          </div>
          
          {isLoading ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary" />
              <span className="ml-3 text-lg">Loading theaters...</span>
            </div>
          ) : filteredTheaters.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Users className="h-12 w-12 mx-auto mb-4 opacity-20" />
              <p className="text-lg">No theaters found</p>
              <p className="text-sm">{searchTerm ? "Try a different search term" : "Add your first theater to get started"}</p>
            </div>
          ) : (
            <div className="rounded-lg border border-white/10 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-white/5">
                    <TableHead>Theater Name</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Screens</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTheaters.map((theater) => (
                  <TableRow key={theater._id} className="hover:bg-white/5">
                    <TableCell className="font-medium">{theater.name}</TableCell>
                    <TableCell className="flex items-center">
                      <MapPin className="h-3 w-3 mr-2 text-gray-400" />
                      {theater.location}
                    </TableCell>
                    <TableCell>{theater.screens} screens</TableCell>
                    <TableCell>{theater.totalSeats} seats</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeClass(theater.status)}`}>
                        {theater.status.charAt(0).toUpperCase() + theater.status.slice(1)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8"
                        onClick={() => {
                          setSelectedTheater(theater);
                          setIsEditDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-red-500"
                        onClick={() => {
                          setSelectedTheater(theater);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        <Trash className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          )}
        </CardContent>
      </Card>
      
      {/* Add Theater Dialog */}
      <TheaterDialog
        isOpen={isAddDialogOpen}
        onClose={() => setIsAddDialogOpen(false)}
        onSubmit={handleAddTheater}
        isSubmitting={isSubmitting}
        mode="add"
      />
      
      {/* Edit Theater Dialog */}
      {selectedTheater && (
        <TheaterDialog
          isOpen={isEditDialogOpen}
          onClose={() => {
            setIsEditDialogOpen(false);
            setSelectedTheater(null);
          }}
          onSubmit={handleEditTheater}
          isSubmitting={isSubmitting}
          theater={selectedTheater}
          mode="edit"
        />
      )}
      
      {/* Delete Theater Confirmation */}
      <DeleteConfirmationDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => {
          setIsDeleteDialogOpen(false);
          setSelectedTheater(null);
        }}
        onConfirm={handleDeleteTheater}
        title="Delete Theater"
        description={`Are you sure you want to delete "${selectedTheater?.name}"? This action cannot be undone.`}
        isDeleting={isSubmitting}
      />
    </div>
  );
};

export default ManageTheaters;
