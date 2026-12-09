import { fetchQueueApi } from "./client";
import { getTicket } from "./tickets";
import type { CounterAssignment, QRCheckInResult } from "../types";

interface StaffCounter {
  id: string;
  queueId: string;
  name: string;
  isOpen: boolean;
}

interface StaffQueue {
  id: string;
  name: string;
}

interface WaitEstimate {
  isOpen: boolean;
  waitingCount: number;
  estimatedWaitMinutes: number | null;
}

interface StaffTicket {
  id: string;
  counterId: string | null;
  ticketCode: string;
  status: "Called" | "Serving";
}

interface WaitingTicket {
  id: string;
  ticketCode: string;
  createdAt: string;
}

interface StaffWaitingQueue {
  estimate: WaitEstimate;
  waitingTickets: WaitingTicket[];
}

export interface StaffQueueData extends StaffWaitingQueue {
  counter: StaffCounter;
  queue: StaffQueue;
  currentTicket: StaffTicket | null;
}

async function staffRequest(
  path: string,
  token: string,
  options?: RequestInit,
  allowNotFound = false,
): Promise<Response> {
  const response = await fetchQueueApi(path, options, token);
  if (!response.ok && !(allowNotFound && response.status === 404)) {
    throw new Error((await response.text()) || `Queue API request failed (${response.status}).`);
  }
  return response;
}

export async function getActiveCounterAssignment(
  staffUserId: string,
  token: string,
): Promise<CounterAssignment | null> {
  const response = await staffRequest(
    `/api/counter-assignments/active?staffUserId=${encodeURIComponent(staffUserId)}`,
    token,
    undefined,
    true,
  );
  return response.status === 404 ? null : response.json();
}

export async function getStaffWaitingQueue(
  queueId: string,
  token: string,
  signal?: AbortSignal,
): Promise<StaffWaitingQueue> {
  const queuePath = `/api/queues/${queueId}`;
  const [estimateResponse, waitingResponse] = await Promise.all([
    staffRequest(`${queuePath}/wait-estimate`, token, { signal }),
    staffRequest(`${queuePath}/tickets?status=Waiting`, token, { signal }),
  ]);
  const [estimate, waitingTickets]: [WaitEstimate, WaitingTicket[]] = await Promise.all([
    estimateResponse.json(),
    waitingResponse.json(),
  ]);
  return { estimate, waitingTickets };
}

export async function getStaffQueue(counterId: string, token: string): Promise<StaffQueueData> {
  const counter: StaffCounter = await (
    await staffRequest(`/api/counters/${counterId}`, token)
  ).json();
  const queuePath = `/api/queues/${counter.queueId}`;
  const [queueResponse, calledResponse, servingResponse, waiting] = await Promise.all([
    staffRequest(queuePath, token),
    staffRequest(`${queuePath}/tickets?status=Called`, token),
    staffRequest(`${queuePath}/tickets?status=Serving`, token),
    getStaffWaitingQueue(counter.queueId, token),
  ]);
  const [queue, called, serving]: [StaffQueue, StaffTicket[], StaffTicket[]] =
    await Promise.all([
      queueResponse.json(),
      calledResponse.json(),
      servingResponse.json(),
    ]);

  const currentTicket = serving.find((ticket) => ticket.counterId === counter.id)
    ?? called.find((ticket) => ticket.counterId === counter.id)
    ?? null;

  return { counter, queue, currentTicket, ...waiting };
}

export async function callNextTicket(counterId: string, token: string): Promise<void> {
  await staffRequest(`/api/counters/${counterId}/tickets/call-next`, token, { method: "POST" });
}

export async function setStaffCounterOpen(counterId: string, isOpen: boolean, token: string): Promise<void> {
  await staffRequest(`/api/counters/${counterId}/open`, token, {
    method: "PATCH",
    body: JSON.stringify({ isOpen }),
  });
}

export async function updateStaffTicket(
  ticketId: string,
  action: "start" | "complete" | "no-show",
  token: string,
): Promise<void> {
  await staffRequest(`/api/tickets/${ticketId}/${action}`, token, { method: "PATCH" });
}

export async function verifyAndCheckInTicket(qrPayload: string, token: string): Promise<QRCheckInResult> {
  try {
    const ticket = await getTicket(qrPayload, token);
    if (ticket) {
      return { success: true, ticketId: ticket.id };
    }
  } catch {
    // The ticket lookup can fail for invalid IDs or inaccessible tickets.
  }

  return {
    success: false,
    ticketId: "",
    message: "Invalid or expired signed QR signature.",
  };
}
