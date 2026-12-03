"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import {
  addOrganizationStaff,
  getAdminOrganization,
  getAdminProfile,
  getMyOrganizationMemberships,
  getOrganizationStaff,
  OrganizationMembership,
  AdminOrganization,
} from "@/app/libs/api/admin";

export default function AdminPage() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [adminName, setAdminName] = useState("");
  const [organization, setOrganization] =
    useState<AdminOrganization | null>(null);
  const [staff, setStaff] = useState<OrganizationMembership[]>([]);

  const [newStaffUserId, setNewStaffUserId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.replace("/auth?mode=signin");
    }
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let cancelled = false;

    async function loadAdminDashboard() {
      setLoading(true);
      setError("");

      try {
        const token = await getToken();

        if (!token) {
          throw new Error("Authentication token is missing. Please sign in again.");
        }

        const profile = await getAdminProfile(token);

        if (cancelled) return;

        setAdminName(`${profile.firstName} ${profile.lastName}`);

        const memberships = await getMyOrganizationMemberships(
          profile.id,
          token
        );

        if (cancelled) return;

        const adminMembership = memberships.find(
          (membership) => membership.role === 2
        );

        if (!adminMembership) {
          setOrganization(null);
          setStaff([]);
          setError(
            "Access denied. Your account does not have an OrganizationAdmin membership."
          );
          return;
        }

        const [organizationData, organizationMemberships] =
          await Promise.all([
            getAdminOrganization(adminMembership.organizationId, token),
            getOrganizationStaff(adminMembership.organizationId, token),
          ]);

        if (cancelled) return;

        setOrganization(organizationData);
        setOrganizationName(organizationData.name);

        setStaff(
          organizationMemberships.filter(
            (membership) => membership.role === 1
          )
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load Admin dashboard."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAdminDashboard();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken, refreshKey]);

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!organization || !newStaffUserId.trim()) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const token = await getToken();

      if (!token) throw new Error("Authentication token is missing.");

      await addOrganizationStaff(
        newStaffUserId.trim(),
        organization.id,
        token
      );

      setNewStaffUserId("");
      setSuccess("Staff member added successfully.");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add Staff member."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveStaff(membershipId: string) {
    if (!window.confirm("Remove this Staff member from your organization?")) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { removeOrganizationStaff } = await import(
        "@/app/libs/api/admin"
      );
      const token = await getToken();

      if (!token) throw new Error("Authentication token is missing.");

      await removeOrganizationStaff(membershipId, token);

      setSuccess("Staff membership removed successfully.");
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove Staff member."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateOrganization(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organization || !organizationName.trim()) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const { updateAdminOrganization } = await import(
        "@/app/libs/api/admin"
      );
      const token = await getToken();

      if (!token) throw new Error("Authentication token is missing.");

      await updateAdminOrganization(
        organization.id,
        organizationName.trim(),
        token
      );

      setOrganization({
        ...organization,
        name: organizationName.trim(),
      });

      setSuccess("Organization name updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update organization."
      );
    } finally {
      setSaving(false);
    }
  }

  if (!isLoaded || !isSignedIn || loading) {
    return (
      <div className="min-h-screen p-8 text-center text-gray-600">
        Loading Organization Admin dashboard...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">
            SmartQueue Management
          </p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Organization Admin
          </h1>
          <p className="mt-2 text-gray-600">
            Welcome, {adminName || "Admin"}
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        {!organization ? (
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-gray-900">
              Organization access required
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              This dashboard is available to users with an OrganizationAdmin
              membership. Your existing Visitor account remains unchanged.
            </p>
          </div>
        ) : (
          <>
            <section className="mb-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <p className="text-sm text-gray-500">Organization</p>
                <h2 className="mt-2 text-xl font-semibold text-gray-900">
                  {organization.name}
                </h2>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-6">
                <p className="text-sm text-gray-500">Staff members</p>
                <p className="mt-2 text-3xl font-bold text-gray-900">
                  {staff.length}
                </p>
              </div>
            </section>

            <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6">
              <h2 className="mb-4 text-lg font-semibold text-gray-900">
                Organization settings
              </h2>

              <form
                onSubmit={handleUpdateOrganization}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  maxLength={200}
                  required
                  aria-label="Organization name"
                  className="min-h-11 flex-1 rounded-lg border border-gray-300 px-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />

                <button
                  type="submit"
                  disabled={saving || !organizationName.trim()}
                  className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Save changes
                </button>
              </form>
            </section>

            <section className="mb-6 rounded-xl border border-gray-200 bg-white p-6">
              <h2 className="mb-2 text-lg font-semibold text-gray-900">
                Add Staff member
              </h2>

              <p className="mb-4 text-sm text-gray-600">
                Enter the existing SmartQueue user profile ID. The user must
                already have a profile.
              </p>

              <form
                onSubmit={handleAddStaff}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  value={newStaffUserId}
                  onChange={(event) => setNewStaffUserId(event.target.value)}
                  placeholder="Existing Staff user profile ID"
                  required
                  className="min-h-11 flex-1 rounded-lg border border-gray-300 px-3 text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />

                <button
                  type="submit"
                  disabled={saving || !newStaffUserId.trim()}
                  className="rounded-lg bg-blue-700 px-5 py-3 font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  Add Staff
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-6">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Staff management
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Staff memberships in your organization
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setRefreshKey((value) => value + 1)}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Refresh
                </button>
              </div>

              {staff.length === 0 ? (
                <p className="rounded-lg bg-gray-50 p-5 text-sm text-gray-600">
                  No Staff members have been assigned to this organization yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-500">
                        <th className="py-3 pr-4 font-medium">Name</th>
                        <th className="py-3 pr-4 font-medium">Email</th>
                        <th className="py-3 pr-4 font-medium">Joined</th>
                        <th className="py-3 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff.map((member) => (
                        <tr
                          key={member.id}
                          className="border-b border-gray-100 last:border-0"
                        >
                          <td className="py-4 pr-4 font-medium text-gray-900">
                            {member.firstName} {member.lastName}
                          </td>
                          <td className="py-4 pr-4 text-gray-600">
                            {member.email}
                          </td>
                          <td className="py-4 pr-4 text-gray-600">
                            {new Date(member.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveStaff(member.id)}
                              disabled={saving}
                              className="font-medium text-red-600 hover:text-red-800 disabled:opacity-50"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
