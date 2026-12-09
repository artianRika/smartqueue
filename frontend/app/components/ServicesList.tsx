"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import ServiceCard from "@/app/components/ServiceCard";
import type { ServiceQueue } from "@/app/libs/types";
import { getServices } from "@/app/libs/api/queues";
import { getMyTickets, type TicketResponse } from "@/app/libs/api/tickets";

export default function ServicesList() {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();

  const [services, setServices] = useState<ServiceQueue[]>([]);
  const [tickets, setTickets] = useState<TicketResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let cancelled = false;

    async function loadServices() {
      try {
        setLoading(true);
        setError("");

        const token = await getToken();

        if (!token) {
          throw new Error("Authentication token is missing.");
        }

        const [servicesData, ticketsData] = await Promise.all([
          getServices(token),
          getMyTickets(token),
        ]);

        if (cancelled) return;

        setServices(servicesData);
        setTickets(ticketsData);
      } catch (err) {
        if (!cancelled) {
          setError(
              err instanceof Error
                  ? err.message
                  : "Failed to load services."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadServices();

    return () => {
      cancelled = true;
    };
  }, [getToken, isLoaded, isSignedIn, userId]);

  if (loading) {
    return (
        <div className="flex justify-center items-center py-16">
          <p className="text-sm font-medium text-gray-500 animate-pulse">
            Loading available queues...
          </p>
        </div>
    );
  }

  if (error) {
    return (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
          {error}
        </div>
    );
  }

  if (services.length === 0) {
    return (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
          <p className="text-gray-600">
            No service queues are currently available.
          </p>
        </div>
    );
  }

  return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
        {services.map((service) => {
          const activeTicket = tickets.find(
              (ticket) =>
                  ticket.queueId === service.id &&
                  (
                      ticket.status === "Waiting" ||
                      ticket.status === "Called" ||
                      ticket.status === "Serving"
                  )
          );

          return (
              <ServiceCard
                  key={`${userId}-${service.id}`}
                  service={service}
                  existingTicketId={activeTicket?.id ?? null}
              />
          );
        })}
      </div>
  );
}