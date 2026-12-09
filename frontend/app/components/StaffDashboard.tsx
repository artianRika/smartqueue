"use client";

import { useEffect, useState } from "react";
import { callNextTicket, getStaffQueue, getStaffWaitingQueue, setStaffCounterOpen, updateStaffTicket } from "../libs/api/staff";
import type { StaffQueueData } from "../libs/api/staff";

interface StaffDashboardProps {
  counterId: string;
  getToken: () => Promise<string | null>;
}

const buttonClass = "rounded-lg border px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50";
const waitingRefreshIntervalMs = 15_000;

async function requireToken(getToken: StaffDashboardProps["getToken"]) {
  const token = await getToken();
  if (!token) throw new Error("Please sign in again to manage the counter.");
  return token;
}

export default function StaffDashboard({ counterId, getToken }: StaffDashboardProps) {
  const [data, setData] = useState<StaffQueueData | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const queueId = data?.queue.id;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const token = await requireToken(getToken);
        const result = await getStaffQueue(counterId, token);
        if (active) setData(result);
      } catch (error) {
        if (active) setError(error instanceof Error ? error.message : "Could not load the counter.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [counterId, getToken]);

  useEffect(() => {
    if (!queueId || busy) return;

    const activeQueueId = queueId;
    const controller = new AbortController();
    const { signal } = controller;
    let inFlight = false;

    async function pollWaitingQueue() {
      if (signal.aborted || inFlight || document.visibilityState !== "visible") return;

      inFlight = true;
      try {
        const token = await requireToken(getToken);
        if (signal.aborted || document.visibilityState !== "visible") return;
        const waiting = await getStaffWaitingQueue(activeQueueId, token, signal);
        if (!signal.aborted) {
          setData(current => current?.queue.id === activeQueueId ? { ...current, ...waiting } : current);
        }
      } catch {
        // Keep the last successful snapshot and try again on the next poll.
      } finally {
        inFlight = false;
      }
    }

    const timer = window.setInterval(pollWaitingQueue, waitingRefreshIntervalMs);
    document.addEventListener("visibilitychange", pollWaitingQueue);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", pollWaitingQueue);
      controller.abort();
    };
  }, [busy, getToken, queueId]);

  async function refresh(action?: (token: string) => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      const token = await requireToken(getToken);
      try {
        await action?.(token);
      } catch (error) {
        setError(error instanceof Error ? error.message : "Could not update the counter.");
      }
      setData(await getStaffQueue(counterId, token));
    } catch (error) {
      setData(null);
      setError(error instanceof Error ? error.message : "Could not load the counter.");
    } finally {
      setBusy(false);
    }
  }

  function changeTicket(action: "start" | "complete" | "no-show") {
    const ticket = data?.currentTicket;
    if (ticket) void refresh(token => updateStaffTicket(ticket.id, action, token));
  }

  if (loading) {
    return <p className="py-16 text-center text-sm text-gray-500">Loading staff dashboard…</p>;
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {data && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-6 shadow-md">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{data.queue.name}</h2>
            <p className="mt-1 text-sm text-gray-600">
              {data.counter.name} · Counter {data.counter.isOpen ? "open" : "closed"}
              {!data.estimate.isOpen && " · Queue paused"}
            </p>
            <p className="mt-1 text-sm text-gray-600">
              {data.estimate.waitingCount} waiting · {data.estimate.estimatedWaitMinutes === null
                ? "Wait estimate unavailable"
                : `Est. wait ${data.estimate.estimatedWaitMinutes} min`}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => refresh(token => setStaffCounterOpen(data.counter.id, !data.counter.isOpen, token))}
            className={`${buttonClass} border-gray-300 bg-gray-50 text-gray-800`}
          >
            {data.counter.isOpen ? "Close Counter" : "Open Counter"}
          </button>
        </section>
      )}
      <button type="button" disabled={busy} onClick={() => refresh()} className={`${buttonClass} self-end border-gray-300 bg-white`}>
        Refresh counter
      </button>
      {data && (
        <section className="rounded-xl border border-gray-200 bg-white p-6 text-center shadow-md">
          <h2 className="text-sm font-semibold text-gray-600">Current ticket</h2>
          {data.currentTicket ? (
            <div className="my-4 flex flex-col items-center gap-4">
              <span className="text-6xl font-extrabold text-sky-600">{data.currentTicket.ticketCode}</span>
              <p className="text-sm text-gray-600">{data.currentTicket.status === "Called" ? "Called" : "In service"}</p>
              <div className="flex flex-wrap justify-center gap-3">
                {data.currentTicket.status === "Called" ? (
                  <>
                    <button type="button" disabled={busy} onClick={() => changeTicket("start")} className={`${buttonClass} border-transparent bg-emerald-700 text-white`}>
                      Start Service
                    </button>
                    <button type="button" disabled={busy} onClick={() => changeTicket("no-show")} className={`${buttonClass} border-gray-300 bg-gray-50`}>
                      Mark Missed
                    </button>
                  </>
                ) : (
                  <button type="button" disabled={busy} onClick={() => changeTicket("complete")} className={`${buttonClass} border-transparent bg-emerald-700 text-white`}>
                    Complete Service
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 py-8">
              <p className="text-sm text-gray-500">{data.estimate.isOpen ? "No active ticket at this counter." : "The queue is paused."}</p>
              <button
                type="button"
                disabled={busy || !data.estimate.isOpen || !data.counter.isOpen}
                onClick={() => refresh(token => callNextTicket(counterId, token))}
                className={`${buttonClass} border-transparent bg-sky-700 text-white`}
              >
                Call Next Ticket
              </button>
            </div>
          )}
        </section>
      )}
      {data && (
        <section aria-labelledby="waiting-tickets-title" className="rounded-xl border border-gray-200 bg-white p-6 shadow-md">
          <h2 id="waiting-tickets-title" className="text-lg font-semibold text-gray-900">Waiting tickets</h2>
          {data.waitingTickets.length === 0 ? (
            <p className="mt-3 text-sm text-gray-600">No visitors are waiting.</p>
          ) : (
            <ol className="mt-2 list-decimal divide-y divide-gray-100 pl-5 text-sm marker:text-gray-500">
              {data.waitingTickets.map((ticket) => {
                const minutes = Math.max(0, Math.floor((now - Date.parse(ticket.createdAt)) / 60_000));
                return (
                  <li key={ticket.id} className="py-3 pl-1">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-semibold text-gray-900">{ticket.ticketCode}</span>
                      <span className="text-gray-600">{minutes === 0 ? "Less than 1 min" : `${minutes} min`}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
