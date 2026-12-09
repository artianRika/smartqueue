import { fetchQueueApi } from "./client";
import type { ServiceQueue } from "../types";

interface QueueResponse {
  id: string;
  organizationId: string;
  organizationName?: string | null;
  name: string;
  description?: string | null;
  ticketPrefix: string;
  isOpen: boolean;
}

interface WaitEstimateResponse {
  queueId: string;
  isOpen: boolean;
  waitingCount: number;
  activeCounters: number;
  averageServiceMinutes: number;
  serviceTimeSampleCount: number;
  estimatedWaitMinutes: number | null;
}

export async function getServices(
    token: string
): Promise<ServiceQueue[]> {
  const res = await fetchQueueApi(
      "/api/queues",
      undefined,
      token
  );

  if (!res.ok) {
    throw new Error("Failed to fetch queues.");
  }

  const queues: QueueResponse[] = await res.json();

  return await Promise.all(
      queues.map(async (queue) => {
        const waitRes = await fetchQueueApi(
            `/api/queues/${queue.id}/wait-estimate`,
            undefined,
            token
        );

        if (!waitRes.ok) {
          throw new Error(`Failed to load waiting estimate for ${queue.name}.`);
        }

        const estimate: WaitEstimateResponse = await waitRes.json();

        return {
          id: queue.id,
          organizationId: queue.organizationId,
          organizationName: queue.organizationName,
          name: queue.name,
          description: queue.description || "",
          ticketPrefix: queue.ticketPrefix,
          isOpen: estimate.isOpen,
          status: estimate.isOpen ? "open" : "paused",
          waiting: estimate.waitingCount,
          estimatedWaitMin: estimate.estimatedWaitMinutes,
          activeCounters: estimate.activeCounters,
        };
      })
  );
}

export async function joinQueue(
    queueId: string,
    token: string
): Promise<{ ticketId: string }> {
  const res = await fetchQueueApi(
      `/api/queues/${queueId}/tickets`,
      { method: "POST" },
      token
  );

  if (!res.ok) {
    const error = await res.text();
    throw new Error(error || "Failed to join queue.");
  }

  const ticket = await res.json();

  return { ticketId: ticket.id };
}