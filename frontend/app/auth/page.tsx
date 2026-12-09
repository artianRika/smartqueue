"use client";

import {
    useAuth,
    useUser,
    SignInButton,
    SignUpButton,
    UserButton,
} from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";

import {
    getAdminProfile,
    getMyOrganizationMemberships,
} from "@/app/libs/api/admin";

import { fetchProfileApi } from "@/app/libs/api/client";

export default function AuthPage() {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const { user, isLoaded: userLoaded } = useUser();
    const router = useRouter();

    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!isLoaded || !userLoaded || !isSignedIn || !user) {
            return;
        }

        let cancelled = false;
        const currentUser = user;

        async function redirectUser() {
            try {
                setError("");

                const token = await getToken();

                if (!token) {
                    throw new Error("Authentication token unavailable.");
                }

                // Check whether the SmartQueue profile exists
                const response = await fetchProfileApi(
                    "/api/userprofiles/me",
                    undefined,
                    token
                );

                // Create a profile for newly registered users
                if (response.status === 404) {
                    const email =
                        currentUser.primaryEmailAddress?.emailAddress;

                    if (!email) {
                        throw new Error("User email is missing.");
                    }

                    const createResponse = await fetchProfileApi(
                        "/api/userprofiles/me",
                        {
                            method: "POST",
                            body: JSON.stringify({
                                firstName: currentUser.firstName || "Unknown",
                                lastName: currentUser.lastName || "User",
                                email,
                            }),
                        },
                        token
                    );

                    if (!createResponse.ok &&
                        createResponse.status !== 409) {
                        throw new Error("Failed to create user profile.");
                    }
                } else if (!response.ok) {
                    throw new Error("Failed to retrieve user profile.");
                }

                const profile = await getAdminProfile(token);

                if (cancelled) return;

                // SuperAdmin
                if (profile.role === 3) {
                    router.replace("/superadmin");
                    return;
                }

                const memberships =
                    await getMyOrganizationMemberships(
                        profile.id,
                        token
                    );

                if (cancelled) return;

                // OrganizationAdmin
                if (memberships.some((m) => m.role === 2)) {
                    router.replace("/admin");
                    return;
                }

                // Staff
                if (memberships.some((m) => m.role === 1)) {
                    router.replace("/staff");
                    return;
                }

                // Visitor
                router.replace("/services");

            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Authentication failed."
                    );
                }
            }
        }

        void redirectUser();

        return () => {
            cancelled = true;
        };

    }, [
        isLoaded,
        userLoaded,
        isSignedIn,
        user,
        getToken,
        router,
        retry,
    ]);

    if (!isLoaded || !userLoaded) {
        return (
            <main className="flex min-h-screen items-center justify-center">
                <p>Loading...</p>
            </main>
        );
    }

    return (
        <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gray-50 px-6">
            <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">

                <Ticket className="mx-auto mb-4 h-10 w-10 text-blue-600" />

                <h1 className="mb-2 text-2xl font-bold text-gray-900">
                    SmartQueue
                </h1>

                <p className="mb-6 text-sm text-gray-500">
                    Manage your tickets and join queues remotely.
                </p>

                {!isSignedIn ? (
                    <div className="flex flex-col gap-3">

                        <SignInButton
                            mode="modal"
                            forceRedirectUrl="/auth"
                        >
                            <button className="cursor-pointer rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700">
                                Sign In
                            </button>
                        </SignInButton>

                        <SignUpButton
                            mode="modal"
                            forceRedirectUrl="/auth"
                        >
                            <button className="cursor-pointer rounded-lg border border-gray-300 px-4 py-3 font-medium text-gray-700 hover:bg-gray-100">
                                Create Account
                            </button>
                        </SignUpButton>

                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center gap-4">

                        <p className="text-sm text-red-600">
                            {error}
                        </p>

                        <button
                            onClick={() => setRetry((previous) => previous + 1)}
                            className="rounded-lg bg-blue-600 px-4 py-3 text-white"
                        >
                            Try Again
                        </button>

                        <UserButton />

                    </div>
                ) : (
                    <p className="animate-pulse text-sm text-gray-500">
                        Redirecting to your dashboard...
                    </p>
                )}

            </div>
        </main>
    );
}