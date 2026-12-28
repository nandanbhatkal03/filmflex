
import React from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@/lib/zodResolver";
import { toast } from "sonner";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const theaterSchema = z.object({
  name: z.string().min(1, "Theater name is required"),
  location: z.string().min(1, "Location is required"),
  screens: z.string().min(1, "Number of screens is required"),
  capacity: z.string().min(1, "Seating capacity is required"),
  basePrice: z.string().regex(/^\d{1,6}$/, "Enter a price in rupees, e.g. 250"),
  status: z.enum(["active", "maintenance", "closed"]),
  description: z.string().optional(),
  amenities: z.array(z.string()).optional(),
});

export type TheaterFormData = z.infer<typeof theaterSchema>;

interface TheaterFormProps {
  defaultValues?: Partial<TheaterFormData>;
  onSubmit: (data: TheaterFormData) => void;
  isSubmitting?: boolean;
}

const TheaterForm: React.FC<TheaterFormProps> = ({
  defaultValues,
  onSubmit,
  isSubmitting = false,
}) => {
  const form = useForm<TheaterFormData>({
    resolver: zodResolver(theaterSchema),
    defaultValues: {
      name: "",
      location: "",
      screens: "",
      capacity: "",
      basePrice: "250",
      status: "active",
      description: "",
      amenities: [],
      ...defaultValues,
    },
  });

  const handleSubmit = async (data: TheaterFormData) => {
    try {
      await onSubmit(data);
      toast.success("Theater saved successfully!");
    } catch (error) {
      console.error("Error saving theater:", error);
      toast.error("Failed to save theater");
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Theater Name</FormLabel>
                <FormControl>
                  <Input placeholder="Theater name" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="location"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Location</FormLabel>
                <FormControl>
                  <Input placeholder="Address or area" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="screens"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Number of Screens</FormLabel>
                <FormControl>
                  <Input type="number" min="1" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="capacity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Total Seating Capacity</FormLabel>
                <FormControl>
                  <Input type="number" min="1" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="basePrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Standard Ticket Price (₹)</FormLabel>
                <FormControl>
                  <Input type="number" min="0" step="10" {...field} />
                </FormControl>
                <p className="text-xs text-gray-400">
                  Used for automatic shows: 20% less before noon, 20% more from 5 PM, ₹50 more Fri-Sun.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="status"
            render={({ field }) => (
              <FormItem className="col-span-2 md:col-span-1">
                <FormLabel>Status</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving..." : "Save Theater"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default TheaterForm;
