
"use client";

import { useState, useEffect } from "react";
import { useAuth, useUser } from "@clerk/nextjs";
import StaffDashboard from "@/app/components/StaffDashboard";
import QRScannerModal from "@/app/components/QRScannerModal";
import { getOrCreateProfileUser } from "@/app/libs/api/auth";
import { getActiveCounterAssignment } from "@/app/libs/api/staff";

type PageStatus = "loading" | "ready" | "unassigned" | "error";

export default function StaffPage() {
  const { getToken, isLoaded: isAuthLoaded } = useAuth();
  const { user, isLoaded: isUserLoaded } = useUser();

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [checkedInTicketId, setCheckedInTicketId] = useState<string | null>(null);
  const [counterId, setCounterId] = useState<string | null>(null);
  const [pageStatus, setPageStatus] = useState<PageStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!isAuthLoaded || !isUserLoaded) return;

    let isMounted = true;

    async function loadStaffAssignment() {
      try {
        if (!user) {
          throw new Error("Please sign in to access staff management.");
        }

        const token = await getToken();

        if (!token) {
          throw new Error("Clerk authentication token is missing. Please sign in again.");
        }

        const email = user.primaryEmailAddress?.emailAddress;

        if (!email) {
          throw new Error("Your account email address could not be found.");
        }

        const fullName =
          user.fullName ||
          [user.firstName, user.lastName].filter(Boolean).join(" ") ||
          email.split("@")[0];

        const profile = await getOrCreateProfileUser(
          fullName,
          email,
          token
        );

        const assignment = await getActiveCounterAssignment(
          profile.id,
          token
        );

        if (!isMounted) return;

        if (!assignment) {
          setPageStatus("unassigned");
          return;
        }

        setCounterId(assignment.counterId);
        setPageStatus("ready");
      } catch (error) {
        if (!isMounted) return;

        console.error("Failed to load staff assignment:", error);
        setErrorMessage(
          error instanceof Error ? error.message : "Something went wrong."
        );
        setPageStatus("error");
      }
    }

    loadStaffAssignment();

    return () => {
      isMounted = false;
    };
  }, [getToken, user, isAuthLoaded, isUserLoaded]);

  function handleCheckInSuccess(ticketId: string) {
    setCheckedInTicketId(ticketId);
    setTimeout(() => setCheckedInTicketId(null), 5000);
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900 flex flex-col">
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
              Staff Counter Management
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Manage queue operations, call next visitors, and verify signed QR codes at the desk.
            </p>
          </div>

          <button
            onClick={() => setIsScannerOpen(true)}
            className="py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white font-medium rounded-lg shadow-sm transition-colors cursor-pointer text-sm flex items-center gap-2"
          >
            Scan QR Code
          </button>
        </div>

        {checkedInTicketId && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold text-center">
            Ticket{" "}
            <span className="font-mono font-bold">{checkedInTicketId}</span>{" "}
            successfully verified and checked in!
          </div>
        )}

        {pageStatus === "loading" && (
          <div className="bg-white rounded-xl p-6 text-center text-gray-600">
            Loading your staff profile and counter assignment...
          </div>
        )}

        {pageStatus === "unassigned" && (
          <div className="bg-white rounded-xl border border-amber-200 p-6 text-center">
            <h2 className="font-semibold text-gray-900">
              No active counter assignment
            </h2>
            <p className="text-sm text-gray-600 mt-2">
              Your SmartQueue profile does not currently have an active counter
              assignment. Please contact your organization administrator.
            </p>
          </div>
        )}

        {pageStatus === "error" && (
          <div className="bg-white rounded-xl border border-red-200 p-6 text-center">
            <h2 className="font-semibold text-red-700">
              Unable to load staff dashboard
            </h2>
            <p className="text-sm text-gray-600 mt-2">{errorMessage}</p>
          </div>
        )}

        {pageStatus === "ready" && counterId && (
          <StaffDashboard key={counterId} counterId={counterId} getToken={getToken} />
        )}

        <QRScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onCheckInSuccess={handleCheckInSuccess}
        />
      </main>
    </div>
  );
}
