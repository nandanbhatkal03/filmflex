// Mock API implementation for testing seat selection functionality
import { mockShowtime, generateSeatLayout } from './mockData';

export const mockShowtimesAPI = {
  getById: async (id: string) => {
    console.log(`Mock API: Getting showtime with ID ${id}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    return mockShowtime;
  },
  
  getSeatLayout: async (showtimeId: string) => {
    console.log(`Mock API: Getting seat layout for showtime ${showtimeId}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    return generateSeatLayout();
  },
  
  lockSeats: async (showtimeId: string, seats: string[]) => {
    console.log(`Mock API: Locking seats ${seats.join(', ')} for showtime ${showtimeId}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    return {
      message: 'Seats locked successfully',
      seats,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000) // 10 minutes from now
    };
  },
  
  releaseSeats: async (showtimeId: string, seats: string[]) => {
    console.log(`Mock API: Releasing seats ${seats.join(', ')} for showtime ${showtimeId}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    return {
      message: 'Seats released successfully',
      seats
    };
  },
  
  reserveSeats: async (showtimeId: string, seats: string[]) => {
    console.log(`Mock API: Reserving seats ${seats.join(', ')} for showtime ${showtimeId}`);
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    return {
      message: 'Seats reserved successfully',
      seats,
      availableSeats: mockShowtime.availableSeats - seats.length
    };
  }
};
