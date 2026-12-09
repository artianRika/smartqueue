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
  isOpen: boolean;
}

interface WaitEstimate {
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

export interface StaffQueueData {
  counter: StaffCounter;
  queue: StaffQueue;
  estimate: WaitEstimate;
  currentTicket: StaffTicket | null;
  waitingTickets: WaitingTicket[];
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

export async function getStaffQueue(counterId: string, token: string): Promise<StaffQueueData> {
  const counter: StaffCounter = await (
    await staffRequest(`/api/counters/${counterId}`, token)
  ).json();
  const queuePath = `/api/queues/${counter.queueId}`;
  const [queueResponse, estimateResponse, calledResponse, servingResponse, waitingResponse] = await Promise.all([
    staffRequest(queuePath, token),
    staffRequest(`${queuePath}/wait-estimate`, token),
    staffRequest(`${queuePath}/tickets?status=Called`, token),
    staffRequest(`${queuePath}/tickets?status=Serving`, token),
    staffRequest(`${queuePath}/tickets?status=Waiting`, token),
  ]);
  const [queue, estimate, called, serving, waitingTickets]: [StaffQueue, WaitEstimate, StaffTicket[], StaffTicket[], WaitingTicket[]] =
    await Promise.all([
      queueResponse.json(),
      estimateResponse.json(),
      calledResponse.json(),
      servingResponse.json(),
      waitingResponse.json(),
    ]);

  const currentTicket = serving.find((ticket) => ticket.counterId === counter.id)
    ?? called.find((ticket) => ticket.counterId === counter.id)
    ?? null;

  return { counter, queue, estimate, currentTicket, waitingTickets };
}

export async function callNextTicket(counterId: string, token: string): Promise<void> {
  await staffRequest(`/api/counters/${counterId}/tickets/call-next`, token, { method: "POST" });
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
