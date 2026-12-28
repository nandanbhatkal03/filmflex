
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
  Calendar,
  Clock,
  Film,
  Users,
  Loader2,
  IndianRupee,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import ShowtimeDialog from "@/components/admin/dialogs/ShowtimeDialog";
import DeleteConfirmationDialog from "@/components/admin/dialogs/DeleteConfirmationDialog";
import { ShowtimeFormData } from "@/components/admin/forms/ShowtimeForm";
import { adminShowtimesAPI, apiErrorMessage, authAPI } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
import CatalogSyncButton from "@/components/admin/CatalogSyncButton";
import { format, parseISO } from "date-fns";

interface Showtime {
  _id: string;
  movieId: {
    _id: string;
    title: string;
    posterUrl: string;
  };
  theaterId: {
    _id: string;
    name: string;
  };
  screen: string;
  date: string;
  time: string;
  availableSeats: number;
  totalSeats: number;
  price: number;
  status: "scheduled" | "ongoing" | "completed" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

const PAGE_SIZE = 50;

const ManageShowtimes: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedShowtime, setSelectedShowtime] = useState<Showtime | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showtimes, setShowtimes] = useState<Showtime[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const { tick, isLiveUpdate } = useLiveRefresh(["showtime", "availability", "movie", "theater"]);
  // The API pages and searches showtimes (there are hundreds once the schedule runs).
  const [page, setPage] = useState(1);
  const [pageInfo, setPageInfo] = useState({ total: 0, totalPages: 1 });
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);
  
  // Fetch showtimes from the backend
  useEffect(() => {
    const quiet = isLiveUpdate();
    const fetchShowtimes = async () => {
      try {
        if (!quiet) setIsLoading(true);
        
        // The admin session cookie is HttpOnly; the stored admin profile says whether one exists (the API re-checks).
        const adminSession = authAPI.getCurrentAdmin();
        if (!adminSession) {
          setError("You must be logged in as an admin to view this page.");
          toast.error("Authentication required");
          return;
        }
        
        const result = await adminShowtimesAPI.getPage<Showtime>(page, search ? { search } : {}, PAGE_SIZE);
        if (Array.isArray(result.items)) {
          setShowtimes(result.items);
          setPageInfo({ total: result.total, totalPages: result.totalPages });
          if (page > result.totalPages) setPage(result.totalPages); // e.g. the last row of the last page was deleted
          setError("");
        } else {
          setShowtimes([]);
          setError("Invalid data format received from server");
        }
      } catch (err: any) {
        console.error("Error fetching showtimes:", err);
        if (quiet) return; // keep the list shown; the next update will retry
        if (err?.response?.status === 401) {
          setError("You are not authorized to view this page. Please log in as an admin.");
          toast.error("Authentication failed");
        } else {
          setError("Failed to load showtimes. Please try again.");
          toast.error("Failed to load showtimes");
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchShowtimes();
  }, [tick, page, search, reloadKey]);

  const getStatusBadgeClass = (status?: string) => {
    if (!status) return 'bg-gray-500/20 text-gray-500';
    
    switch (status) {
      case 'scheduled':
        return 'bg-blue-500/20 text-blue-500';
      case 'ongoing':
        return 'bg-green-500/20 text-green-500';
      case 'completed':
        return 'bg-gray-500/20 text-gray-500';
      case 'cancelled':
        return 'bg-red-500/20 text-red-500';
      default:
        return 'bg-gray-500/20 text-gray-500';
    }
  };

  const filteredShowtimes = showtimes; // filtered by the API (search covers every page)

  const toPayload = (data: ShowtimeFormData) => ({
    movieId: data.movieId,
    theaterId: data.theaterId,
    screen: data.screen,
    // Local calendar date; toISOString() would shift it to UTC and can change the day
    date: format(data.date, 'yyyy-MM-dd'),
    time: data.time,
    totalSeats: parseInt(data.seatsTotal, 10),
    price: Number(data.price),
    status: data.status,
  });

  const reload = async () => setReloadKey((k) => k + 1);

  const handleAddShowtime = async (data: ShowtimeFormData) => {
    try {
      setIsSubmitting(true);
      await adminShowtimesAPI.create(toPayload(data));
      await reload();
      setIsAddDialogOpen(false);
      toast.success("Showtime added");
    } catch (error) {
      toast.error(`Could not add showtime: ${apiErrorMessage(error)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditShowtime = async (data: ShowtimeFormData) => {
    if (!selectedShowtime) return;
    try {
      setIsSubmitting(true);
      await adminShowtimesAPI.update(selectedShowtime._id, toPayload(data));
      await reload();
      setIsEditDialogOpen(false);
      setSelectedShowtime(null);
      toast.success("Showtime updated");
    } catch (error) {
      toast.error(`Could not update showtime: ${apiErrorMessage(error)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteShowtime = async () => {
    try {
      setIsSubmitting(true);

      if (selectedShowtime) {
        await adminShowtimesAPI.delete(selectedShowtime._id);
        await reload();

        setIsDeleteDialogOpen(false);
        setSelectedShowtime(null);
        toast.success("Showtime deleted successfully!");
      }
    } catch (error) {
      toast.error(`Could not delete showtime: ${apiErrorMessage(error)}`);
    } finally {
      setIsSubmitting(false);
    }
  };
  
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Manage Showtimes</CardTitle>
            <CardDescription>
              Add, edit, or remove showtimes for movies across theaters.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <CatalogSyncButton action="rebuild-schedule" />
            <Button onClick={() => setIsAddDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Showtime
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
              <Input
                type="search"
                placeholder="Search showtimes by movie or theater..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <Button variant="outline" size="icon">
              <Filter className="h-4 w-4" />
            </Button>
          </div>

          {isLoading ? (
            <div className="flex justify-center items-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary" />
            </div>
          ) : error ? (
            <div className="py-10 text-center">
              <p className="text-red-500">{error}</p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => window.location.reload()}
              >
                Try Again
              </Button>
            </div>
          ) : filteredShowtimes.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-gray-500">
                No showtimes found. Try adjusting your search or add a new showtime.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Movie</TableHead>
                  <TableHead>Theater</TableHead>
                  <TableHead>Screen</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Seats</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredShowtimes.map((showtime) => (
                  <TableRow key={showtime._id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded overflow-hidden bg-filmflex-secondary/20">
                          {showtime.movieId?.posterUrl ? (
                            <img
                              src={showtime.movieId.posterUrl}
                              alt={showtime.movieId.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Film className="h-full w-full p-2 text-filmflex-secondary" />
                          )}
                        </div>
                        <div className="font-medium">{showtime.movieId.title}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{showtime.theaterId.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium">{showtime.screen}</span>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <div className="flex items-center">
                          <Calendar className="h-3 w-3 mr-2 text-gray-400" />
                          {format(parseISO(showtime.date), 'MMM dd, yyyy')}
                        </div>
                        <div className="flex items-center text-xs text-gray-400 mt-1">
                          <Clock className="h-3 w-3 mr-2" />
                          {showtime.time}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>₹{showtime.price?.toLocaleString('en-IN')}</TableCell>
                    <TableCell>
                      {showtime.availableSeats} / {showtime.totalSeats}
                      <div className="w-full bg-filmflex-secondary/30 h-1 mt-1 rounded-full overflow-hidden">
                        <div
                          className="bg-filmflex-primary h-full"
                          style={{ width: `${(showtime.availableSeats / showtime.totalSeats) * 100}%` }}
                        ></div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`px-2 py-1 rounded-full text-xs ${getStatusBadgeClass(
                          showtime.status
                        )}`}
                      >
                        {showtime.status ? showtime.status.charAt(0).toUpperCase() + showtime.status.slice(1) : 'Unknown'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => {
                          setSelectedShowtime(showtime);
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
                          setSelectedShowtime(showtime);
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
          )}
          {!isLoading && !error && pageInfo.total > 0 && (
            <nav className="mt-4 flex items-center justify-between text-sm text-gray-400" aria-label="Showtime pages">
              <span>
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, pageInfo.total)} of {pageInfo.total} showtimes
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <span aria-live="polite">
                  Page {page} of {pageInfo.totalPages}
                </span>
                <Button variant="outline" size="sm" disabled={page >= pageInfo.totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </nav>
          )}
        </CardContent>
      </Card>

      {/* Add Showtime Dialog */}
      <ShowtimeDialog
        isOpen={isAddDialogOpen}
        onClose={() => setIsAddDialogOpen(false)}
        onSubmit={handleAddShowtime}
        isSubmitting={isSubmitting}
        mode="add"
      />

      {/* Edit Showtime Dialog */}
      {selectedShowtime && (
        <ShowtimeDialog
          isOpen={isEditDialogOpen}
          onClose={() => {
            setIsEditDialogOpen(false);
            setSelectedShowtime(null);
          }}
          onSubmit={handleEditShowtime}
          isSubmitting={isSubmitting}
          showtime={{
            id: selectedShowtime._id,
            movieId: selectedShowtime.movieId._id,
            theaterId: selectedShowtime.theaterId._id,
            screen: selectedShowtime.screen,
            date: parseISO(selectedShowtime.date),
            time: selectedShowtime.time,
            price: String(selectedShowtime.price),
            seatsTotal: selectedShowtime.totalSeats.toString(),
            status: selectedShowtime.status,
          }}
          mode="edit"
        />
      )}

      {/* Delete Showtime Confirmation */}
      <DeleteConfirmationDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => {
          setIsDeleteDialogOpen(false);
          setSelectedShowtime(null);
        }}
        onConfirm={handleDeleteShowtime}
        title="Delete Showtime"
        description={selectedShowtime ? `Are you sure you want to delete this showtime for "${selectedShowtime.movieId.title}"? This action cannot be undone.` : "Are you sure you want to delete this showtime? This action cannot be undone."}
        isDeleting={isSubmitting}
      />
    </div>
  );
};

export default ManageShowtimes;
