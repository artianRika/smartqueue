"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Ticket, RefreshCw } from "lucide-react";

import {
    getMyTickets,
    type TicketResponse,
} from "@/app/libs/api/tickets";

import { getServices } from "@/app/libs/api/queues";
import type { ServiceQueue } from "@/app/libs/types";

export default function Dashboard() {
    const router = useRouter();
    const { isLoaded, isSignedIn, getToken, userId } = useAuth();
    const { user } = useUser();

    const [tickets, setTickets] = useState<TicketResponse[]>([]);
    const [services, setServices] = useState<ServiceQueue[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        if (!isLoaded) return;

        if (!isSignedIn) {
            router.replace("/");
            return;
        }

        let cancelled = false;

        async function loadDashboard() {
            try {
                setLoading(true);
                setError("");

                const token = await getToken();

                if (!token) {
                    throw new Error("Authentication token is missing.");
                }

                const [ticketData, serviceData] = await Promise.all([
                    getMyTickets(token),
                    getServices(token),
                ]);

                if (cancelled) return;

                setTickets(ticketData);
                setServices(serviceData);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Failed to load tickets."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void loadDashboard();

        return () => {
            cancelled = true;
        };
    }, [isLoaded, isSignedIn, getToken, router, refreshKey, userId]);

    const isActive = (ticket: TicketResponse) =>
        ticket.status === "Waiting" ||
        ticket.status === "Called" ||
        ticket.status === "Serving";

    const activeTickets = tickets.filter(isActive);
    const historyTickets = tickets.filter(ticket => !isActive(ticket));

    const getStatusStyle = (status: TicketResponse["status"]) => {
        switch (status) {
            case "Waiting":
                return "bg-blue-100 text-blue-700";
            case "Called":
                return "bg-amber-100 text-amber-700";
            case "Serving":
                return "bg-purple-100 text-purple-700";
            case "Completed":
                return "bg-green-100 text-green-700";
            case "Cancelled":
            case "NoShow":
                return "bg-red-100 text-red-700";
            case "Expired":
                return "bg-gray-100 text-gray-600";
        }
    };

    function renderTicket(ticket: TicketResponse) {
        const service = services.find(
            service => service.id === ticket.queueId
        );

        return (
            <div
                key={ticket.id}
                className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            >
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <p className="text-xs text-gray-500">
                            {service?.organizationName || "Organization"}
                        </p>

                        <h3 className="mt-1 font-semibold text-gray-900">
                            {service?.name || "Service Queue"}
                        </h3>

                        <p className="mt-2 text-3xl font-bold text-blue-600">
                            {ticket.ticketCode}
                        </p>
                    </div>

                    <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(ticket.status)}`}
                    >
                        {ticket.status === "NoShow"
                            ? "No Show"
                            : ticket.status}
                    </span>
                </div>

                <p className="mt-4 text-sm text-gray-500">
                    Created: {new Date(ticket.createdAt).toLocaleString()}
                </p>

                {isActive(ticket) && (
                    <Link
                        href={`/ticket/${ticket.id}`}
                        className="mt-4 block rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-blue-700"
                    >
                        View My Ticket
                    </Link>
                )}
            </div>
        );
    }

    if (!isLoaded || !isSignedIn) {
        return (
            <main className="p-8">
                Loading...
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-gray-100 px-6 py-8 text-gray-900">
            <div className="mx-auto max-w-5xl">

                {/* Header */}
                <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold">
                            My Tickets
                        </h1>

                        <p className="mt-1 text-sm text-gray-600">
                            Welcome, {user?.firstName || "Visitor"}.
                            Manage your active tickets and view your history.
                        </p>
                    </div>

                    <button
                        onClick={() => setRefreshKey(key => key + 1)}
                        disabled={loading}
                        className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
                    >
                        <RefreshCw
                            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                </div>

                {error && (
                    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
                        {error}
                    </div>
                )}

                {loading ? (
                    <p className="py-12 text-center text-gray-500">
                        Loading your tickets...
                    </p>
                ) : !error ? (
                    <>
                        {/* Overview */}
                        <div className="mb-8 grid grid-cols-2 gap-4">
                            <div className="rounded-xl border border-gray-200 bg-white p-5">
                                <p className="text-sm text-gray-500">
                                    Active Tickets
                                </p>

                                <p className="mt-2 text-3xl font-bold text-blue-600">
                                    {activeTickets.length}
                                </p>
                            </div>

                            <div className="rounded-xl border border-gray-200 bg-white p-5">
                                <p className="text-sm text-gray-500">
                                    Total Tickets
                                </p>

                                <p className="mt-2 text-3xl font-bold">
                                    {tickets.length}
                                </p>
                            </div>
                        </div>

                        {/* Active tickets */}
                        <section className="mb-10">
                            <h2 className="mb-4 text-xl font-bold">
                                Active Tickets
                            </h2>

                            {activeTickets.length === 0 ? (
                                <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                                    <Ticket className="mx-auto mb-3 h-10 w-10 text-gray-400" />

                                    <p className="text-gray-600">
                                        You have no active tickets.
                                    </p>

                                    <Link
                                        href="/services"
                                        className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
                                    >
                                        Browse Queues
                                    </Link>
                                </div>
                            ) : (
                                <div className="grid gap-4 md:grid-cols-2">
                                    {activeTickets.map(renderTicket)}
                                </div>
                            )}
                        </section>

                        {/* Ticket history */}
                        <section>
                            <h2 className="mb-4 text-xl font-bold">
                                Ticket History
                            </h2>

                            {historyTickets.length === 0 ? (
                                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
                                    No ticket history available.
                                </div>
                            ) : (
                                <div className="grid gap-4 md:grid-cols-2">
                                    {historyTickets.map(renderTicket)}
                                </div>
                            )}
                        </section>
                    </>
                ) : null}
            </div>
        </main>
    );
}