"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import type { Ticket } from "@/app/libs/types";

import {
  getTicket,
  moveBackTicket,
  cancelTicket,
} from "../libs/api/tickets";

import { useNotification } from "./notifications/NotificationProvider";

interface ActiveTicketViewProps {
  initialTicket: Ticket;
}

export default function ActiveTicketView({
                                           initialTicket,
                                         }: ActiveTicketViewProps) {
  const router = useRouter();
  const { getToken } = useAuth();
  const { notify } = useNotification();

  const [ticket, setTicket] = useState<Ticket>(initialTicket);
  const [busy, setBusy] = useState(false);
  const [refreshError, setRefreshError] = useState("");

  const actionInProgress = useRef(false);

  const isWaiting = ticket.status === "Waiting";
  const isCalled = ticket.status === "Called";
  const isServing = ticket.status === "Serving";
  const isCompleted = ticket.status === "Completed";
  const isCancelled = ticket.status === "Cancelled";
  const isNoShow = ticket.status === "NoShow";
  const isExpired = ticket.status === "Expired";

  const isActive = isWaiting || isCalled || isServing;

  // Refresh active tickets every 5 seconds
  useEffect(() => {
    if (!isActive || busy) return;

    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;

    async function refreshTicket() {
      try {
        if (actionInProgress.current) return;

        const token = await getToken();

        if (!token) {
          throw new Error("Authentication token is missing.");
        }

        const updated = await getTicket(ticket.id, token);

        if (!cancelled && !actionInProgress.current) {
          setTicket(updated);
          setRefreshError("");
        }
      } catch {
        if (!cancelled) {
          setRefreshError("Unable to refresh ticket. Retrying...");
        }
      } finally {
        if (!cancelled) {
          timeout = setTimeout(refreshTicket, 5000);
        }
      }
    }

    timeout = setTimeout(refreshTicket, 5000);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [ticket.id, isActive, busy, getToken]);

  async function handleMoveBack() {
    if (!isWaiting || actionInProgress.current) return;

    actionInProgress.current = true;
    setBusy(true);

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication token is missing.");
      }

      const updated = await moveBackTicket(ticket.id, token);

      setTicket(updated);

      notify(
          "success",
          "Position updated",
          "Your position in the queue has been updated."
      );
    } catch (error) {
      notify(
          "error",
          "Unable to update position",
          error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }

  async function handleLeaveQueue() {
    if ((!isWaiting && !isCalled) || actionInProgress.current) {
      return;
    }

    if (!window.confirm("Are you sure you want to leave this queue?")) {
      return;
    }

    actionInProgress.current = true;
    setBusy(true);

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication token is missing.");
      }

      await cancelTicket(ticket.id, token);

      setTicket(previous => ({
        ...previous,
        status: "Cancelled",
      }));

      notify(
          "success",
          "Queue left",
          "You have successfully left the queue."
      );

      router.push("/services");
    } catch (error) {
      notify(
          "error",
          "Unable to leave queue",
          error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }

  const statusStyles: Record<Ticket["status"], string> = {
    Waiting: "bg-blue-100 text-blue-700",
    Called: "bg-amber-100 text-amber-700",
    Serving: "bg-purple-100 text-purple-700",
    Completed: "bg-green-100 text-green-700",
    Cancelled: "bg-red-100 text-red-700",
    NoShow: "bg-red-100 text-red-700",
    Expired: "bg-gray-100 text-gray-600",
  };

  return (
      <div className="w-full max-w-md mx-auto flex flex-col gap-5">

        {/* Status notifications */}

        {isCalled && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-center animate-pulse">
              <p className="font-bold text-lg">
                It's your turn!
              </p>

              <p className="text-sm">
                Please proceed to your assigned counter.
              </p>
            </div>
        )}

        {isServing && (
            <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-center">
              <p className="font-bold text-lg">
                Service in progress
              </p>

              <p className="text-sm">
                You are currently being served.
              </p>
            </div>
        )}

        {isCompleted && (
            <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-900 text-center">
              <p className="font-bold text-lg">
                Service completed
              </p>

              <p className="text-sm">
                Thank you for using SmartQueue.
              </p>
            </div>
        )}

        {(isCancelled || isNoShow || isExpired) && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-gray-700 text-center">
              <p className="font-bold text-lg">
                {isCancelled
                    ? "Ticket cancelled"
                    : isNoShow
                        ? "Your turn was missed"
                        : "Ticket expired"}
              </p>

              <p className="text-sm">
                This ticket is no longer active.
              </p>
            </div>
        )}

        {/* Main ticket card */}

        <div className="bg-white rounded-xl shadow-md border border-gray-200 p-6 text-center">

        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          {ticket.serviceName}
        </span>

          <h1 className="text-5xl font-extrabold text-sky-600 mt-2 mb-4">
            {ticket.number}
          </h1>

          <span
              className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${statusStyles[ticket.status]}`}
          >
          {isNoShow ? "No Show" : ticket.status}
        </span>

          {/* Waiting statistics */}

          {isWaiting && (
              <div className="grid grid-cols-2 gap-2 py-4 px-2 bg-gray-50 rounded-xl border border-gray-200 my-5 text-center">

                <div className="border-r border-gray-200">
                  <p className="text-xs font-bold uppercase text-gray-400">
                    People ahead
                  </p>

                  <p className="text-xl font-extrabold text-sky-600 mt-1">
                    {ticket.positionAhead}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-bold uppercase text-gray-400">
                    Est. Wait
                  </p>

                  <p className="text-xl font-extrabold text-gray-900 mt-1">
                    {ticket.estimatedWaitMin > 0
                        ? `~${ticket.estimatedWaitMin} min`
                        : "N/A"}
                  </p>
                </div>

              </div>
          )}

          {/* Ticket verification */}

          {(isWaiting || isCalled) && (
              <div className="mt-5 flex flex-col items-center">
                <p className="text-xs text-gray-500 mb-2">
                  Your ticket number
                </p>

                <div className="w-full p-4 bg-gray-50 border border-gray-200 rounded-xl">
                  <p className="text-2xl font-mono font-bold text-gray-900">
                    {ticket.number}
                  </p>
                </div>

                <span className="text-xs text-gray-400 mt-2">
              Present your ticket number to the staff.
            </span>
              </div>
          )}

          {isActive && (
              <p className="text-xs text-gray-400 mt-5">
                Updates automatically every 5 seconds
              </p>
          )}

          {refreshError && isActive && (
              <p className="text-xs text-amber-600 mt-2">
                {refreshError}
              </p>
          )}

        </div>

        {/* Visitor actions */}

        {(isWaiting || isCalled) && (
            <div className="flex flex-col gap-2.5">

              {isWaiting && (
                  <button
                      disabled={busy}
                      onClick={handleMoveBack}
                      className="w-full py-2.5 px-4 bg-white hover:bg-gray-50 text-gray-800 font-medium rounded-xl border border-gray-300 transition-colors text-sm disabled:opacity-50"
                  >
                    {busy
                        ? "Updating ticket..."
                        : "Come back later (up to 3 spots back)"}
                  </button>
              )}

              <button
                  disabled={busy}
                  onClick={handleLeaveQueue}
                  className="w-full py-2.5 px-4 bg-white hover:bg-red-50 text-red-600 font-medium rounded-xl border border-red-200 transition-colors text-sm disabled:opacity-50"
              >
                Leave queue
              </button>

            </div>
        )}

        {/* Return navigation */}

        <button
            disabled={busy}
            onClick={() => router.push("/dashboard")}
            className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-xl transition-colors text-sm disabled:opacity-50"
        >
          Back to My Tickets
        </button>

      </div>
  );
}