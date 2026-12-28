
import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import TheaterForm, { TheaterFormData } from "../forms/TheaterForm";
import type { Theater } from "@/types/api.generated";

interface TheaterDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: TheaterFormData) => void;
  isSubmitting?: boolean;
  theater?: Theater;
  mode: "add" | "edit";
}

const TheaterDialog: React.FC<TheaterDialogProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  theater,
  mode,
}) => {
  // Convert theater data to form data format
  const formDefaultValues = theater ? {
    name: theater.name,
    location: theater.location,
    screens: String(theater.screens),
    capacity: theater.totalSeats ? String(theater.totalSeats) : '',
    basePrice: String(theater.basePrice ?? 250),
    status: theater.status,
    description: theater.description || '',
    amenities: theater.amenities || []
  } : undefined;
  
  const handleSubmit = (data: TheaterFormData) => {
    onSubmit(data);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            {mode === "add" ? "Add New Theater" : "Edit Theater"}
          </DialogTitle>
          <DialogDescription>
            {mode === "add"
              ? "Fill in the details below to add a new theater."
              : "Update the theater details below."}
          </DialogDescription>
        </DialogHeader>

        <TheaterForm
          defaultValues={formDefaultValues}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      </DialogContent>
    </Dialog>
  );
};

export default TheaterDialog;
