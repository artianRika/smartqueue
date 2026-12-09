export type QueueStatus = "open" | "paused";
export type UserRole =
  | "Visitor"
  | "Staff"
  | "OrganizationAdmin"
  | "SuperAdmin";

export interface CounterAssignment {
  id: string;
  counterId: string;
  staffUserId: string;
  staffName: string | null;
  assignedAt: string;
  endedAt: string | null;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
  notificationLeadTime: number; // e.g., notify when 3 people ahead or 10 mins left
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export type TicketStatus =
    | "Waiting"
    | "Called"
    | "Serving"
    | "Completed"
    | "Cancelled"
    | "NoShow"
    | "Expired";

export interface ServiceQueue {
  id: string;
  organizationId?: string;
  organizationName?: string | null;
  name: string;
  description?: string;
  status?: string;
  isOpen?: boolean;
  ticketPrefix: string;
  waiting?: number;
  estimatedWaitMin?: number | null;
  activeCounters?: number;
}

export interface Ticket {
  id: string;
  number: string;
  serviceId: string;
  serviceName: string;
  status: TicketStatus;
  positionAhead: number;
  estimatedWaitMin: number;
  counterId?: string;
  signedQrPayload: string;
  notificationLeadTime: number;
  createdAt: string;
}

export interface QRCheckInResult {
  success: boolean;
  ticketId: string;
  message?: string;
}
