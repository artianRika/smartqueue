import { fetchQueueApi } from "./client";
import type { Ticket, TicketStatus } from "../types";

export interface TicketResponse {
  id: string;
  queueId: string;
  userId: string;
  userName: string | null;
  counterId: string | null;
  number: number;
  ticketCode: string;
  ticketDate: string;
  status: TicketStatus;
  createdAt: string;
  calledAt: string | null;
  serviceStartedAt: string | null;
  completedAt: string | null;
}

export async function getMyTickets(
    token: string
): Promise<TicketResponse[]> {
  const res = await fetchQueueApi(
      "/api/tickets/me",
      undefined,
      token
  );

  if (!res.ok) {
    throw new Error("Failed to retrieve your tickets.");
  }

  return await res.json();
}

export async function getTicket(
    ticketId: string,
    token?: string | null
): Promise<Ticket> {
  const ticketRes = await fetchQueueApi(
      `/api/tickets/${ticketId}`,
      undefined,
      token
  );

  if (!ticketRes.ok) {
    throw new Error("Failed to retrieve ticket.");
  }

  const ticket: TicketResponse = await ticketRes.json();

  const [posRes, queueRes, waitRes] = await Promise.all([
    fetchQueueApi(
        `/api/tickets/${ticketId}/position`,
        undefined,
        token
    ),
    fetchQueueApi(
        `/api/queues/${ticket.queueId}`,
        undefined,
        token
    ),
    fetchQueueApi(
        `/api/queues/${ticket.queueId}/wait-estimate`,
        undefined,
        token
    ),
  ]);

  if (!posRes.ok || !queueRes.ok || !waitRes.ok) {
    throw new Error("Failed to retrieve ticket details.");
  }

  const position = await posRes.json();
  const queue = await queueRes.json();
  const estimate = await waitRes.json();

  const positionAhead =
      position.position === null
          ? 0
          : Math.max(0, position.position - 1);

  const estimatedWaitMin =
      ticket.status === "Waiting" && estimate.activeCounters > 0
          ? Math.ceil(
              (positionAhead * estimate.averageServiceMinutes) /
              estimate.activeCounters
          )
          : 0;

  return {
    id: ticket.id,
    number: ticket.ticketCode,
    serviceId: ticket.queueId,
    serviceName: queue.name,
    status: ticket.status,
    positionAhead,
    estimatedWaitMin,
    counterId: ticket.counterId ?? undefined,
    signedQrPayload: "",
    notificationLeadTime: 3,
    createdAt: ticket.createdAt,
  };
}

export async function moveBackTicket(
    ticketId: string,
    token?: string | null
): Promise<Ticket> {
  const res = await fetchQueueApi(
      `/api/tickets/${ticketId}/postpone`,
      { method: "PATCH" },
      token
  );

  if (!res.ok) {
    throw new Error(
        (await res.text()) || "Failed to postpone ticket."
    );
  }

  return await getTicket(ticketId, token);
}

export async function cancelTicket(
    ticketId: string,
    token?: string | null
): Promise<{ success: boolean }> {
  const res = await fetchQueueApi(
      `/api/tickets/${ticketId}/cancel`,
      { method: "PATCH" },
      token
  );

  if (!res.ok) {
    throw new Error(
        (await res.text()) || "Failed to cancel ticket."
    );
  }

  return { success: true };
}