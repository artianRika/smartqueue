"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { joinQueue } from "@/app/libs/api/queues";
import type { ServiceQueue } from "@/app/libs/types";

interface ServiceCardProps {
  service: ServiceQueue;
  existingTicketId: string | null;
}

export default function ServiceCard({
                                      service,
                                      existingTicketId,
                                    }: ServiceCardProps) {
  const router = useRouter();
  const { getToken } = useAuth();

  const [isJoining, setIsJoining] = useState(false);
  const [joinedTicketId, setJoinedTicketId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const activeTicketId = joinedTicketId ?? existingTicketId;
  const isServiceOpen = service.isOpen === true;

  const handleAction = async () => {
    if (activeTicketId) {
      router.push(`/ticket/${activeTicketId}`);
      return;
    }

    if (!isServiceOpen || isJoining) return;

    try {
      setIsJoining(true);
      setError("");

      const token = await getToken();

      if (!token) {
        throw new Error("Authentication token is missing.");
      }

      const ticket = await joinQueue(service.id, token);

      setJoinedTicketId(ticket.ticketId);

      router.push(`/ticket/${ticket.ticketId}`);
    } catch (err) {
      setError(
          err instanceof Error
              ? err.message
              : "Failed to join queue."
      );
    } finally {
      setIsJoining(false);
    }
  };

  const getButtonStyle = () => {
    if (isJoining) {
      return "bg-sky-600 opacity-70 text-white cursor-wait";
    }

    if (activeTicketId) {
      return "bg-white text-sky-600 border-2 border-sky-600 hover:bg-sky-50";
    }

    if (isServiceOpen) {
      return "bg-sky-600 hover:opacity-90 text-white";
    }

    return "bg-gray-100 text-gray-400 cursor-not-allowed";
  };

  const getButtonLabel = () => {
    if (isJoining) return "Joining...";
    if (activeTicketId) return "View My Ticket";
    if (isServiceOpen) return "Join queue";
    return "Unavailable";
  };

  return (
      <div className="border border-gray-200 p-5 rounded-xl bg-white shadow-sm flex flex-col justify-between">
        <div>
          <p className="text-xs font-medium text-gray-500 mb-2">
            {service.organizationName || "Organization"}
          </p>

          <div className="flex justify-between items-start mb-2">
            <h3 className="font-semibold text-lg text-gray-900">
              {service.name}
            </h3>

            <div className="flex items-center gap-2">
              {activeTicketId && (
                  <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                Ticket Active
              </span>
              )}

              <span
                  className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${
                      isServiceOpen
                          ? "bg-green-100 text-green-800"
                          : "bg-amber-100 text-amber-800"
                  }`}
              >
              {isServiceOpen ? "Open" : "Paused"}
            </span>
            </div>
          </div>

          <p className="text-sm text-gray-500 mb-4">
            {service.description || "Join the virtual queue."}
          </p>

          <div className="grid grid-cols-3 gap-3 bg-gray-50 rounded-lg p-3 mb-4">
            <div>
              <p className="text-xs text-gray-500">Waiting</p>
              <p className="font-semibold text-gray-900">
                {service.waiting ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Est. wait</p>
              <p className="font-semibold text-gray-900">
                {service.estimatedWaitMin == null
                    ? "N/A"
                    : `${service.estimatedWaitMin} min`}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Active counters</p>
              <p className="font-semibold text-gray-900">
                {service.activeCounters ?? "—"}
              </p>
            </div>
          </div>

          {error && (
              <p className="text-sm text-red-600 mb-3">
                {error}
              </p>
          )}
        </div>

        <button
            onClick={handleAction}
            disabled={isJoining || (!isServiceOpen && !activeTicketId)}
            className={`w-full py-2.5 px-4 rounded-lg font-medium transition-colors ${getButtonStyle()}`}
        >
          {getButtonLabel()}
        </button>
      </div>
  );
}