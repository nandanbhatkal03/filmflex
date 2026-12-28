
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
import { adminShowtimesAPI, apiErrorMessage } from "@/utils/api";
import { useAdminShowtimePage, useInvalidatingMutation } from "@/hooks/queries";
import { qk } from "@/hooks/query-keys";
import { statusOf } from "@/lib/query-client";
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

/** What the API takes to create or update a showtime. */
type ShowtimePayload = {
  movieId: string;
  theaterId: string;
  screen: string;
  date: string;
  time: string;
  totalSeats: number;
  price: number;
  status: ShowtimeFormData["status"];
};

const ManageShowtimes: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedShowtime, setSelectedShowtime] = useState<Showtime | null>(null);
  // The API pages and searches showtimes (there are hundreds once the schedule runs).
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Live: show, seat-count, movie and theater changes invalidate this query (LiveQuerySync).
  const showtimesQuery = useAdminShowtimePage<Showtime>(page, search, PAGE_SIZE);
  const showtimes = showtimesQuery.data?.items ?? [];
  const pageInfo = { total: showtimesQuery.data?.total ?? 0, totalPages: showtimesQuery.data?.totalPages ?? 1 };
  const isLoading = showtimesQuery.isPending;
  const error = showtimesQuery.isError
    ? statusOf(showtimesQuery.error) === 401
      ? "You are not authorized to view this page. Please log in as an admin."
      : "Failed to load showtimes. Please try again."
    : "";
  // The last row of the last page was deleted: step back a page.
  useEffect(() => {
    if (page > pageInfo.totalPages) setPage(pageInfo.totalPages);
  }, [page, pageInfo.totalPages]);

  // Writes refresh every showtime list in the cache (this table, the public pages, theater pages).
  const changed = [qk.showtimes.all, qk.theaters.all, qk.admin.all];
  const createShowtime = useInvalidatingMutation((payload: ShowtimePayload) => adminShowtimesAPI.create(payload), changed);
  const updateShowtime = useInvalidatingMutation(
    ({ id, payload }: { id: string; payload: ShowtimePayload }) => adminShowtimesAPI.update(id, payload),
    changed,
  );
  const deleteShowtime = useInvalidatingMutation((id: string) => adminShowtimesAPI.delete(id), changed);
  const isSubmitting = createShowtime.isPending || updateShowtime.isPending || deleteShowtime.isPending;

  const getStatusBadgeClass = (status?: string) => {
    if (!status) return 'bg-gray-500/20 text-gray-400';
    
    switch (status) {
      case 'scheduled':
        return 'bg-blue-500/20 text-blue-500';
      case 'ongoing':
        return 'bg-green-500/20 text-green-400';
      case 'completed':
        return 'bg-gray-500/20 text-gray-400';
      case 'cancelled':
        return 'bg-red-500/20 text-red-500';
      default:
        return 'bg-gray-500/20 text-gray-400';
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


  const handleAddShowtime = async (data: ShowtimeFormData) => {
    try {
      await createShowtime.mutateAsync(toPayload(data));
      setIsAddDialogOpen(false);
      toast.success("Showtime added");
    } catch (error) {
      toast.error(`Could not add showtime: ${apiErrorMessage(error)}`);
    }
  };

  const handleEditShowtime = async (data: ShowtimeFormData) => {
    if (!selectedShowtime) return;
    try {
      await updateShowtime.mutateAsync({ id: selectedShowtime._id, payload: toPayload(data) });
      setIsEditDialogOpen(false);
      setSelectedShowtime(null);
      toast.success("Showtime updated");
    } catch (error) {
      toast.error(`Could not update showtime: ${apiErrorMessage(error)}`);
    }
  };

  const handleDeleteShowtime = async () => {
    try {
      if (selectedShowtime) {
        await deleteShowtime.mutateAsync(selectedShowtime._id);

        setIsDeleteDialogOpen(false);
        setSelectedShowtime(null);
        toast.success("Showtime deleted successfully!");
      }
    } catch (error) {
      toast.error(`Could not delete showtime: ${apiErrorMessage(error)}`);
    }
  };
  
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <div>
            <CardTitle>Manage Showtimes</CardTitle>
            <CardDescription>
              Add, edit, or remove showtimes for movies across theaters.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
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
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
              <Input
                type="search"
                placeholder="Search showtimes by movie or theater..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center items-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-filmflex-primary-text" />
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
              <p className="text-gray-400">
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
                        aria-label="Edit showtime"
                        onClick={() => {
                          setSelectedShowtime(showtime);
                          setIsEditDialogOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-red-500"
                        aria-label="Delete showtime"
                        onClick={() => {
                          setSelectedShowtime(showtime);
                          setIsDeleteDialogOpen(true);
                        }}
                      >
                        <Trash className="h-4 w-4" aria-hidden="true" />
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
