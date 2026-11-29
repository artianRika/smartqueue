
"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useState, FormEvent } from "react";
import {
  Shield,
  CheckCircle2,
  User,
  Mail,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_PROFILE_API_URL;

type UserProfile = {
  id: string;
  clerkUserId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: number;
  createdAt: string;
};

export default function UserProfilePage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState(false);

  // Fetch the authenticated user's SmartQueue profile.
  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      setLoading(false);
      setError("Please sign in to view your profile.");
      return;
    }

    let cancelled = false;

    async function fetchProfile() {
      try {
        if (!API_URL) {
          throw new Error("Profile API URL is not configured.");
        }

        const token = await getToken();

        if (!token) {
          throw new Error("Authentication token is unavailable.");
        }

        const response = await fetch(
          `${API_URL}/api/userprofiles/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          const message = await response.text();
          throw new Error(
            message || `Profile request failed: ${response.status}`
          );
        }

        const data: UserProfile = await response.json();

        if (!cancelled) {
          setProfile(data);
          setFullName(
            `${data.firstName ?? ""} ${data.lastName ?? ""}`.trim()
          );
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your profile."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchProfile();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken]);

  // Update the user's first and last name.
  const handleSave = async (e: FormEvent) => {
    e.preventDefault();

    if (!profile) return;

    setSaving(true);
    setSavedMessage(false);
    setError("");

    try {
      const token = await getToken();

      if (!token) {
        throw new Error("Authentication token is unavailable.");
      }

      const nameParts = fullName.trim().split(/\s+/);
      const firstName = nameParts.shift() || "";
      const lastName = nameParts.join(" ");

      if (!firstName) {
        throw new Error("Please enter your full name.");
      }

      const response = await fetch(
        `${API_URL}/api/userprofiles/me`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            firstName,
            lastName,
          }),
        }
      );

      if (!response.ok) {
        const message = await response.text();
        throw new Error(
          message || `Profile update failed: ${response.status}`
        );
      }

      const updatedProfile: UserProfile = await response.json();

      setProfile(updatedProfile);
      setFullName(
        `${updatedProfile.firstName} ${updatedProfile.lastName}`.trim()
      );
      setSavedMessage(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save profile changes."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading your profile...
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  if (!profile) return null;

  const roleLabel =
    profile.role === 0 ? "Visitor" : `Role ${profile.role}`;

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Account Settings
        </h1>
        <p className="text-sm text-gray-500 mt-1">
          Manage your personal account information
        </p>
      </div>

      {/* Profile Header */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6 flex flex-col sm:flex-row items-center gap-5">
        <div className="h-16 w-16 rounded-full bg-blue-600 text-white flex items-center justify-center text-2xl font-bold shrink-0">
          {(profile.firstName || "?").charAt(0).toUpperCase()}
        </div>

        <div className="text-center sm:text-left flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900">
              {profile.firstName} {profile.lastName}
            </h2>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 w-fit mx-auto sm:mx-0">
              <Shield className="h-3 w-3" />
              {roleLabel}
            </span>
          </div>

          <p className="text-sm text-gray-500">{profile.email}</p>
        </div>
      </div>

      {/* Personal Information */}
      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
          <h3 className="text-base font-semibold text-gray-900 border-b border-gray-100 pb-3">
            Personal Information
          </h3>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Full Name
            </label>

            <div className="relative">
              <User className="h-4 w-4 text-gray-400 absolute left-3 top-3" />

              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email Address
            </label>

            <div className="relative">
              <Mail className="h-4 w-4 text-gray-400 absolute left-3 top-3" />

              <input
                type="email"
                disabled
                value={profile.email}
                className="w-full pl-9 pr-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg text-sm cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        {/* Save */}
        <div className="flex items-center justify-end gap-4">
          {savedMessage && (
            <span className="flex items-center gap-1.5 text-sm text-green-600 font-medium">
              <CheckCircle2 className="h-4 w-4" />
              Changes saved
            </span>
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium rounded-lg text-sm transition cursor-pointer"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
