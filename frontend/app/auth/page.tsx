"use client";

import {
  useAuth,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import Link from "next/link";
import { Ticket } from "lucide-react";

export default function AuthPage() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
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
                    forceRedirectUrl="/services"
                >
                  <button className="cursor-pointer rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700">
                    Sign In
                  </button>
                </SignInButton>

                <SignUpButton
                    mode="modal"
                    forceRedirectUrl="/services"
                >
                  <button className="cursor-pointer rounded-lg border border-gray-300 px-4 py-3 font-medium text-gray-700 hover:bg-gray-100">
                    Create Account
                  </button>
                </SignUpButton>
              </div>
          ) : (
              <div className="flex items-center justify-center gap-4">
                <Link
                    href="/services"
                    className="rounded-lg bg-blue-600 px-4 py-3 text-white"
                >
                  Go to Services
                </Link>

                <UserButton />
              </div>
          )}

        </div>
      </main>
  );
}