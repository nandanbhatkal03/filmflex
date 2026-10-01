
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import ShowtimeForm, { ShowtimeFormData } from "../forms/ShowtimeForm";

interface ShowtimeDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ShowtimeFormData) => void;
  isSubmitting?: boolean;
  showtime?: {
    id: string;
    movieId: string;
    theaterId: string;
    screen: string;
    date: Date;
    time: string;
    seatsAvailable: string;
    seatsTotal: string;
    status: "scheduled" | "ongoing" | "completed" | "cancelled";
  };
  mode: "add" | "edit";
}

const ShowtimeDialog: React.FC<ShowtimeDialogProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  showtime,
  mode,
}) => {
  const handleSubmit = (data: ShowtimeFormData) => {
    onSubmit(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {mode === "add" ? "Add New Showtime" : "Edit Showtime"}
          </DialogTitle>
          <DialogDescription>
            {mode === "add"
              ? "Fill in the details below to add a new showtime."
              : "Update the showtime details below."}
          </DialogDescription>
        </DialogHeader>

        <ShowtimeForm
          defaultValues={showtime}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      </DialogContent>
    </Dialog>
  );
};

export default ShowtimeDialog;
