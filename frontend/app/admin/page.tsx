"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";

import {
  getAdminProfile,
  getAdminOrganization,
  getMyOrganizationMemberships,
  getOrganizationStaff,
  addOrganizationStaff,
  removeOrganizationStaff,
  updateAdminOrganization,
  type AdminOrganization,
  type OrganizationMembership,
} from "@/app/libs/api/admin";

import {
  getOrganizationQueues,
  createQueue,
  updateQueue,
  deleteQueue,
  setQueueOpen,
  getQueueCounters,
  createCounter,
  updateCounter,
  deleteCounter,
  setCounterOpen,
  getActiveAssignmentByCounter,
  assignStaffToCounter,
  endCounterAssignment,
  type ManagedQueue,
  type ManagedCounter,
  type ManagedAssignment,
} from "@/app/libs/api/management";

import {
  UserRole,
  getAllOrganizations,
} from "@/app/libs/api/superadmin";

type Tab = "overview" | "staff" | "queues" | "counters";

type CounterWithAssignment = ManagedCounter & {
  assignment: ManagedAssignment | null;
};

const card =
    "rounded-xl border border-gray-200 bg-white p-6";

const input =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500";

const primary =
    "rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50";

const secondary =
    "rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-100 disabled:opacity-50";

const danger =
    "rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50";

export default function AdminPage() {
  const { isLoaded, isSignedIn, getToken, userId } = useAuth();

  // Keep the latest Clerk token function without triggering
  // the dashboard loading effect when its reference changes.
  const getTokenRef = useRef(getToken);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [adminName, setAdminName] = useState("");

  const [organizations, setOrganizations] =
      useState<AdminOrganization[]>([]);

  const [selectedOrganizationId, setSelectedOrganizationId] =
      useState("");

  const [organization, setOrganization] =
      useState<AdminOrganization | null>(null);

  const [memberships, setMemberships] =
      useState<OrganizationMembership[]>([]);

  const [queues, setQueues] = useState<ManagedQueue[]>([]);

  const [counters, setCounters] =
      useState<CounterWithAssignment[]>([]);

  // Organization settings
  const [organizationName, setOrganizationName] = useState("");

  // Staff form
  const [newStaffEmail, setNewStaffEmail] = useState("");

  // Queue form
  const [queueName, setQueueName] = useState("");
  const [queueDescription, setQueueDescription] = useState("");
  const [ticketPrefix, setTicketPrefix] = useState("");
  const [editingQueueId, setEditingQueueId] =
      useState<string | null>(null);

  // Counter form
  const [selectedQueueId, setSelectedQueueId] = useState("");
  const [counterName, setCounterName] = useState("");
  const [editingCounterId, setEditingCounterId] =
      useState<string | null>(null);

  // Counter assignments
  const [selectedStaff, setSelectedStaff] =
      useState<Record<string, string>>({});

  const staff = memberships.filter(
      (member) => member.role === UserRole.Staff
  );

  const assignableMembers = memberships.filter(
      (member) =>
          member.role === UserRole.Staff ||
          member.role === UserRole.OrganizationAdmin
  );

  // LOAD DASHBOARD

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError("");
      setOrganization(null);
      setMemberships([]);
      setQueues([]);
      setCounters([]);

      try {
        const token = await getTokenRef.current();

        if (!token) {
          throw new Error("Authentication token is missing.");
        }

        const profile = await getAdminProfile(token);

        if (cancelled) return;

        let availableOrganizations: AdminOrganization[];

        if (profile.role === UserRole.SuperAdmin) {
          availableOrganizations = await getAllOrganizations(token);
        } else {
          const userMemberships =
              await getMyOrganizationMemberships(profile.id, token);

          const adminMemberships = userMemberships.filter(
              (membership) =>
                  membership.role === UserRole.OrganizationAdmin
          );

          availableOrganizations = await Promise.all(
              adminMemberships.map((membership) =>
                  getAdminOrganization(
                      membership.organizationId,
                      token
                  )
              )
          );
        }

        if (cancelled) return;

        setAdminName(
            `${profile.firstName} ${profile.lastName}`.trim()
        );

        setOrganizations(availableOrganizations);

        if (availableOrganizations.length === 0) {
          setOrganization(null);
          setMemberships([]);
          setQueues([]);
          setCounters([]);

          setError(
              "Your account does not have access to an organization."
          );

          return;
        }

        // Use the selected organization, or the first available one.
        // Do not update selectedOrganizationId inside this effect.
        const currentOrganization =
            availableOrganizations.find(
                (item) => item.id === selectedOrganizationId
            ) || availableOrganizations[0];

        const [organizationData, memberData, queueData] =
            await Promise.all([
              getAdminOrganization(currentOrganization.id, token),
              getOrganizationStaff(currentOrganization.id, token),
              getOrganizationQueues(currentOrganization.id, token),
            ]);

        if (cancelled) return;

        const counterGroups = await Promise.all(
            queueData.map((queue) =>
                getQueueCounters(queue.id, token)
            )
        );

        const allCounters = counterGroups.flat();

        const counterData = await Promise.all(
            allCounters.map(async (counter) => ({
              ...counter,
              assignment: await getActiveAssignmentByCounter(
                  counter.id,
                  token
              ),
            }))
        );

        if (cancelled) return;

        setOrganization(organizationData);
        setOrganizationName(organizationData.name);
        setMemberships(memberData);
        setQueues(queueData);
        setCounters(counterData);

        setSelectedQueueId((previous) =>
            queueData.some((queue) => queue.id === previous)
                ? previous
                : queueData[0]?.id || ""
        );
      } catch (err) {
        if (!cancelled) {
          setOrganization(null);
          setMemberships([]);
          setQueues([]);
          setCounters([]);

          setError(
              err instanceof Error
                  ? err.message
                  : "Failed to load dashboard."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, [
    isLoaded,
    isSignedIn,
    userId,
    selectedOrganizationId,
    refreshKey,
  ]);

  // SHARED ACTION HANDLER

  async function runAction(
      action: (token: string) => Promise<unknown>,
      message: string
  ): Promise<boolean> {
    if (saving || loading) return false;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const token = await getTokenRef.current();

      if (!token) {
        throw new Error("Authentication token is missing.");
      }

      await action(token);

      setSuccess(message);
      setLoading(true);
      setRefreshKey((previous) => previous + 1);

      return true;
    } catch (err) {
      setError(
          err instanceof Error
              ? err.message
              : "Operation failed."
      );

      return false;
    } finally {
      setSaving(false);
    }
  }

  function resetQueueForm() {
    setEditingQueueId(null);
    setQueueName("");
    setQueueDescription("");
    setTicketPrefix("");
  }

  function resetCounterForm() {
    setEditingCounterId(null);
    setCounterName("");
  }

  function handleOrganizationChange(id: string) {
    if (id === organization?.id) return;

    setLoading(true);
    setSelectedOrganizationId(id);
    setSelectedQueueId("");
    setSelectedStaff({});
    setNewStaffEmail("");
    setSuccess("");
    setError("");

    resetQueueForm();
    resetCounterForm();
  }

  // ORGANIZATION

  async function handleUpdateOrganization(
      event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organization || !organizationName.trim()) return;

    await runAction(
        (token) =>
            updateAdminOrganization(
                organization.id,
                organizationName.trim(),
                token
            ),
        "Organization updated successfully."
    );
  }

  // STAFF

  async function handleAddStaff(
      event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organization || !newStaffEmail.trim()) return;

    const saved = await runAction(
        (token) =>
            addOrganizationStaff(
                newStaffEmail.trim(),
                organization.id,
                token
            ),
        "Staff member added successfully."
    );

    if (saved) setNewStaffEmail("");
  }

  async function handleRemoveStaff(
      member: OrganizationMembership
  ) {
    const hasAssignment = counters.some(
        (counter) =>
            counter.assignment?.staffUserId === member.userId
    );

    if (hasAssignment) {
      setError("End the staff member's active assignment first.");
      return;
    }

    if (!window.confirm("Remove this staff member?")) return;

    await runAction(
        (token) => removeOrganizationStaff(member.id, token),
        "Staff member removed successfully."
    );
  }

  // QUEUES

  async function handleSaveQueue(
      event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!organization || !queueName.trim()) return;

    if (
        !editingQueueId &&
        !/^[A-Z]{1,10}$/.test(ticketPrefix.trim())
    ) {
      setError("Ticket prefix must contain 1–10 uppercase letters.");
      return;
    }

    const saved = await runAction(
        (token) =>
            editingQueueId
                ? updateQueue(
                    editingQueueId,
                    {
                      name: queueName.trim(),
                      description: queueDescription.trim(),
                    },
                    token
                )
                : createQueue(
                    {
                      organizationId: organization.id,
                      name: queueName.trim(),
                      description: queueDescription.trim(),
                      ticketPrefix: ticketPrefix.trim(),
                    },
                    token
                ),
        editingQueueId
            ? "Queue updated successfully."
            : "Queue created successfully."
    );

    if (saved) resetQueueForm();
  }

  function handleEditQueue(queue: ManagedQueue) {
    setEditingQueueId(queue.id);
    setQueueName(queue.name);
    setQueueDescription(queue.description || "");
    setTicketPrefix(queue.ticketPrefix);
  }

  async function handleDeleteQueue(queue: ManagedQueue) {
    if (
        counters.some(
            (counter) =>
                counter.queueId === queue.id && counter.assignment
        )
    ) {
      setError("End active counter assignments before deleting this queue.");
      return;
    }

    if (!window.confirm(`Delete queue "${queue.name}"?`)) return;

    const deleted = await runAction(
        (token) => deleteQueue(queue.id, token),
        "Queue deleted successfully."
    );

    if (deleted && editingQueueId === queue.id) {
      resetQueueForm();
    }
  }

  // COUNTERS

  async function handleSaveCounter(
      event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!selectedQueueId || !counterName.trim()) return;

    const saved = await runAction(
        (token) =>
            editingCounterId
                ? updateCounter(
                    editingCounterId,
                    counterName.trim(),
                    token
                )
                : createCounter(
                    selectedQueueId,
                    counterName.trim(),
                    token
                ),
        editingCounterId
            ? "Counter updated successfully."
            : "Counter created successfully."
    );

    if (saved) resetCounterForm();
  }

  function handleEditCounter(counter: ManagedCounter) {
    setEditingCounterId(counter.id);
    setSelectedQueueId(counter.queueId);
    setCounterName(counter.name);
  }

  async function handleDeleteCounter(
      counter: CounterWithAssignment
  ) {
    if (counter.assignment) {
      setError("End the active assignment before deleting this counter.");
      return;
    }

    if (!window.confirm(`Delete counter "${counter.name}"?`)) return;

    const deleted = await runAction(
        (token) => deleteCounter(counter.id, token),
        "Counter deleted successfully."
    );

    if (deleted && editingCounterId === counter.id) {
      resetCounterForm();
    }
  }

  // ASSIGNMENTS

  async function handleAssignStaff(counterId: string) {
    const staffUserId = selectedStaff[counterId];

    if (!staffUserId) return;

    const saved = await runAction(
        (token) =>
            assignStaffToCounter(counterId, staffUserId, token),
        "Staff assigned successfully."
    );

    if (saved) {
      setSelectedStaff((previous) => ({
        ...previous,
        [counterId]: "",
      }));
    }
  }

  async function handleEndAssignment(assignmentId: string) {
    if (!window.confirm("End this counter assignment?")) return;

    await runAction(
        (token) => endCounterAssignment(assignmentId, token),
        "Assignment ended successfully."
    );
  }

  function statusBadge(isOpen: boolean) {
    return (
        <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
                isOpen
                    ? "bg-green-100 text-green-700"
                    : "bg-gray-100 text-gray-600"
            }`}
        >
        {isOpen ? "Open" : "Closed"}
      </span>
    );
  }

  // AUTHENTICATION STATES

  if (!isLoaded) {
    return (
        <main className="p-8 text-center text-gray-600">
          Loading authentication...
        </main>
    );
  }

  if (!isSignedIn) {
    return (
        <main className="mx-auto max-w-xl p-8 text-gray-900">
          <div className={card}>
            <h1 className="mb-4 text-xl font-bold">
              Authentication required
            </h1>

            <Link href="/auth" className={primary}>
              Sign In
            </Link>
          </div>
        </main>
    );
  }

  if (loading) {
    return (
        <main className="p-8 text-center text-gray-600">
          Loading Organization Admin dashboard...
        </main>
    );
  }

  // DASHBOARD

  return (
      <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900 sm:px-8">
        <div className="mx-auto max-w-7xl">

          {/* HEADER */}

          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">
                SmartQueue Management
              </p>

              <h1 className="mt-2 text-3xl font-bold">
                Organization Admin
              </h1>

              <p className="mt-2 text-gray-600">
                Welcome, {adminName || "Admin"}
              </p>
            </div>

            <div className="flex items-center gap-3">
              {organizations.length > 0 && (
                  <select
                      className={input}
                      value={organization?.id || selectedOrganizationId}
                      aria-label="Select organization"
                      disabled={saving}
                      onChange={(event) =>
                          handleOrganizationChange(event.target.value)
                      }
                  >
                    {organizations.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                    ))}
                  </select>
              )}

              <button
                  type="button"
                  disabled={saving}
                  className={secondary}
                  onClick={() => {
                    setLoading(true);
                    setSuccess("");
                    setRefreshKey((previous) => previous + 1);
                  }}
              >
                Refresh
              </button>
            </div>
          </header>

          {/* MESSAGES */}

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
              <div className={card}>
                <h2 className="text-lg font-semibold">
                  Organization unavailable
                </h2>

                <p className="mt-2 text-sm text-gray-600">
                  OrganizationAdmin access is required, or the
                  organization data could not be loaded.
                </p>
              </div>
          ) : (
              <>
                {/* STATISTICS */}

                <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: "Organization",
                      value: organization.name,
                    },
                    {
                      label: "Staff Members",
                      value: staff.length,
                    },
                    {
                      label: "Queues",
                      value: queues.length,
                    },
                    {
                      label: "Counters",
                      value: counters.length,
                    },
                  ].map((item) => (
                      <div key={item.label} className={card}>
                        <p className="text-sm text-gray-500">
                          {item.label}
                        </p>

                        <p className="mt-2 text-2xl font-bold">
                          {item.value}
                        </p>
                      </div>
                  ))}
                </section>

                {/* TABS */}

                <nav className="mb-6 flex gap-2 overflow-x-auto border-b border-gray-200">
                  {(
                      ["overview", "staff", "queues", "counters"] as Tab[]
                  ).map((tab) => (
                      <button
                          key={tab}
                          type="button"
                          onClick={() => setActiveTab(tab)}
                          className={`border-b-2 px-5 py-3 text-sm font-medium capitalize ${
                              activeTab === tab
                                  ? "border-blue-600 text-blue-600"
                                  : "border-transparent text-gray-500 hover:text-gray-900"
                          }`}
                      >
                        {tab}
                      </button>
                  ))}
                </nav>

                {/* OVERVIEW */}

                {activeTab === "overview" && (
                    <section className="space-y-6">
                      <div className={card}>
                        <h2 className="mb-4 text-lg font-semibold">
                          Organization Settings
                        </h2>

                        <form
                            onSubmit={handleUpdateOrganization}
                            className="flex flex-col gap-3 sm:flex-row"
                        >
                          <input
                              className={input}
                              value={organizationName}
                              aria-label="Organization name"
                              onChange={(event) =>
                                  setOrganizationName(event.target.value)
                              }
                              maxLength={200}
                              required
                          />

                          <button
                              type="submit"
                              className={`${primary} whitespace-nowrap`}
                              disabled={saving || !organizationName.trim()}
                          >
                            Save Changes
                          </button>
                        </form>
                      </div>

                      <div className={card}>
                        <h2 className="mb-4 text-lg font-semibold">
                          Operational Overview
                        </h2>

                        <div className="grid gap-4 sm:grid-cols-3">
                          {[
                            {
                              label: "Open Queues",
                              value: queues.filter((q) => q.isOpen).length,
                            },
                            {
                              label: "Open Counters",
                              value: counters.filter((c) => c.isOpen).length,
                            },
                            {
                              label: "Active Assignments",
                              value: counters.filter((c) => c.assignment).length,
                            },
                          ].map((item) => (
                              <div
                                  key={item.label}
                                  className="rounded-lg bg-gray-50 p-4"
                              >
                                <p className="text-sm text-gray-500">
                                  {item.label}
                                </p>

                                <p className="mt-2 text-2xl font-bold">
                                  {item.value}
                                </p>
                              </div>
                          ))}
                        </div>
                      </div>
                    </section>
                )}

                {/* STAFF */}

                {activeTab === "staff" && (
                    <section className="space-y-6">
                      <div className={card}>
                        <h2 className="mb-2 text-lg font-semibold">
                          Add Staff Member
                        </h2>

                        <p className="mb-4 text-sm text-gray-500">
                          Enter an existing SmartQueue user profile ID.
                        </p>

                        <form
                            onSubmit={handleAddStaff}
                            className="flex flex-col gap-3 sm:flex-row"
                        >
                          <input
                              type="email"
                              className={input}
                              placeholder="Staff email address"
                              aria-label="Staff email address"
                              value={newStaffEmail}
                              onChange={(event) =>
                                  setNewStaffEmail(event.target.value)
                              }
                              required
                          />

                          <button
                              type="submit"
                              className={`${primary} whitespace-nowrap`}
                              disabled={saving || !newStaffEmail.trim()}
                          >
                            Add Staff
                          </button>
                        </form>
                      </div>

                      <div className={`${card} overflow-x-auto`}>
                        <h2 className="mb-4 text-lg font-semibold">
                          Staff Members
                        </h2>

                        <table className="w-full text-left text-sm">
                          <thead className="border-b text-gray-500">
                          <tr>
                            <th className="py-3">Name</th>
                            <th className="py-3">Email</th>
                            <th className="py-3">Assignment</th>
                            <th className="py-3 text-right">Action</th>
                          </tr>
                          </thead>

                          <tbody>
                          {staff.map((member) => {
                            const assignedCounter = counters.find(
                                (counter) =>
                                    counter.assignment?.staffUserId ===
                                    member.userId
                            );

                            return (
                                <tr
                                    key={member.id}
                                    className="border-b border-gray-100"
                                >
                                  <td className="py-4 pr-4 font-medium">
                                    {member.firstName} {member.lastName}
                                  </td>

                                  <td className="py-4 pr-4">
                                    {member.email}
                                  </td>

                                  <td className="py-4 pr-4">
                                    {assignedCounter?.name || "Unassigned"}
                                  </td>

                                  <td className="py-4 text-right">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        className="font-medium text-red-600"
                                        onClick={() =>
                                            handleRemoveStaff(member)
                                        }
                                    >
                                      Remove
                                    </button>
                                  </td>
                                </tr>
                            );
                          })}
                          </tbody>
                        </table>

                        {staff.length === 0 && (
                            <p className="py-6 text-center text-sm text-gray-500">
                              No staff members yet.
                            </p>
                        )}
                      </div>
                    </section>
                )}

                {/* QUEUES */}

                {activeTab === "queues" && (
                    <section className="space-y-6">
                      <div className={card}>
                        <h2 className="mb-4 text-lg font-semibold">
                          {editingQueueId ? "Edit Queue" : "Create Queue"}
                        </h2>

                        <form
                            onSubmit={handleSaveQueue}
                            className="space-y-4"
                        >
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label className="mb-2 block text-sm font-medium">
                                Queue Name
                              </label>

                              <input
                                  className={input}
                                  placeholder="Registration"
                                  value={queueName}
                                  onChange={(event) =>
                                      setQueueName(event.target.value)
                                  }
                                  required
                              />
                            </div>

                            <div>
                              <label className="mb-2 block text-sm font-medium">
                                Ticket Prefix
                              </label>

                              <input
                                  className={input}
                                  placeholder="REG"
                                  value={ticketPrefix}
                                  onChange={(event) =>
                                      setTicketPrefix(
                                          event.target.value.toUpperCase()
                                      )
                                  }
                                  maxLength={10}
                                  disabled={!!editingQueueId}
                                  required
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-2 block text-sm font-medium">
                              Description
                            </label>

                            <textarea
                                className={input}
                                value={queueDescription}
                                onChange={(event) =>
                                    setQueueDescription(event.target.value)
                                }
                                placeholder="Queue description"
                                rows={3}
                            />
                          </div>

                          <div className="flex gap-3">
                            <button
                                type="submit"
                                className={primary}
                                disabled={saving || !queueName.trim()}
                            >
                              {editingQueueId
                                  ? "Save Changes"
                                  : "Create Queue"}
                            </button>

                            {editingQueueId && (
                                <button
                                    type="button"
                                    className={secondary}
                                    onClick={resetQueueForm}
                                >
                                  Cancel
                                </button>
                            )}
                          </div>
                        </form>
                      </div>

                      <div className={`${card} overflow-x-auto`}>
                        <h2 className="mb-4 text-lg font-semibold">
                          Organization Queues
                        </h2>

                        <table className="w-full text-left text-sm">
                          <thead className="border-b text-gray-500">
                          <tr>
                            <th className="py-3">Queue</th>
                            <th className="py-3">Prefix</th>
                            <th className="py-3">Status</th>
                            <th className="py-3">Counters</th>
                            <th className="py-3 text-right">Actions</th>
                          </tr>
                          </thead>

                          <tbody>
                          {queues.map((queue) => (
                              <tr
                                  key={queue.id}
                                  className="border-b border-gray-100"
                              >
                                <td className="py-4 pr-4">
                                  <p className="font-medium">
                                    {queue.name}
                                  </p>

                                  <p className="text-xs text-gray-500">
                                    {queue.description}
                                  </p>
                                </td>

                                <td className="py-4">
                                  {queue.ticketPrefix}
                                </td>

                                <td className="py-4">
                                  {statusBadge(queue.isOpen)}
                                </td>

                                <td className="py-4">
                                  {
                                    counters.filter(
                                        (counter) =>
                                            counter.queueId === queue.id
                                    ).length
                                  }
                                </td>

                                <td className="py-4">
                                  <div className="flex justify-end gap-3">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        className="font-medium text-green-700"
                                        onClick={() =>
                                            runAction(
                                                (token) =>
                                                    setQueueOpen(
                                                        queue.id,
                                                        !queue.isOpen,
                                                        token
                                                    ),
                                                queue.isOpen
                                                    ? "Queue closed."
                                                    : "Queue opened."
                                            )
                                        }
                                    >
                                      {queue.isOpen ? "Close" : "Open"}
                                    </button>

                                    <button
                                        type="button"
                                        disabled={saving}
                                        className="font-medium text-blue-600"
                                        onClick={() => handleEditQueue(queue)}
                                    >
                                      Edit
                                    </button>

                                    <button
                                        type="button"
                                        disabled={saving}
                                        className="font-medium text-red-600"
                                        onClick={() => handleDeleteQueue(queue)}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                          ))}
                          </tbody>
                        </table>

                        {queues.length === 0 && (
                            <p className="py-6 text-center text-sm text-gray-500">
                              No queues created yet.
                            </p>
                        )}
                      </div>
                    </section>
                )}

                {/* COUNTERS */}

                {activeTab === "counters" && (
                    <section className="space-y-6">
                      <div className={card}>
                        <h2 className="mb-4 text-lg font-semibold">
                          {editingCounterId
                              ? "Edit Counter"
                              : "Create Counter"}
                        </h2>

                        {queues.length === 0 ? (
                            <p className="text-sm text-gray-500">
                              Create a queue before adding counters.
                            </p>
                        ) : (
                            <form
                                onSubmit={handleSaveCounter}
                                className="grid gap-4 sm:grid-cols-2"
                            >
                              <div>
                                <label className="mb-2 block text-sm font-medium">
                                  Queue
                                </label>

                                <select
                                    className={input}
                                    value={selectedQueueId}
                                    disabled={!!editingCounterId}
                                    onChange={(event) =>
                                        setSelectedQueueId(event.target.value)
                                    }
                                    required
                                >
                                  <option value="">Select Queue</option>

                                  {queues.map((queue) => (
                                      <option key={queue.id} value={queue.id}>
                                        {queue.name}
                                      </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="mb-2 block text-sm font-medium">
                                  Counter Name
                                </label>

                                <input
                                    className={input}
                                    placeholder="Counter 1"
                                    value={counterName}
                                    onChange={(event) =>
                                        setCounterName(event.target.value)
                                    }
                                    required
                                />
                              </div>

                              <div className="flex gap-3 sm:col-span-2">
                                <button
                                    type="submit"
                                    className={primary}
                                    disabled={
                                        saving ||
                                        !selectedQueueId ||
                                        !counterName.trim()
                                    }
                                >
                                  {editingCounterId
                                      ? "Save Changes"
                                      : "Create Counter"}
                                </button>

                                {editingCounterId && (
                                    <button
                                        type="button"
                                        className={secondary}
                                        onClick={resetCounterForm}
                                    >
                                      Cancel
                                    </button>
                                )}
                              </div>
                            </form>
                        )}
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        {counters.map((counter) => {
                          const queue = queues.find(
                              (item) => item.id === counter.queueId
                          );

                          const assignedMember = memberships.find(
                              (member) =>
                                  member.userId ===
                                  counter.assignment?.staffUserId
                          );

                          const assignedName = assignedMember
                              ? `${assignedMember.firstName} ${assignedMember.lastName}`
                              : counter.assignment?.staffName ||
                              counter.assignment?.staffUserId;

                          return (
                              <div key={counter.id} className={card}>
                                <div className="mb-5 flex items-center justify-between">
                                  <div>
                                    <h3 className="text-lg font-semibold">
                                      {counter.name}
                                    </h3>

                                    <p className="text-sm text-gray-500">
                                      {queue?.name || "Queue"}
                                    </p>
                                  </div>

                                  {statusBadge(counter.isOpen)}
                                </div>

                                <div className="mb-5 rounded-lg bg-gray-50 p-4">
                                  <p className="mb-3 text-sm font-medium">
                                    Staff Assignment
                                  </p>

                                  {counter.assignment ? (
                                      <>
                                        <p className="font-semibold text-green-700">
                                          {assignedName}
                                        </p>

                                        <p className="mt-1 text-xs text-gray-500">
                                          Assigned:{" "}
                                          {new Date(
                                              counter.assignment.assignedAt
                                          ).toLocaleString()}
                                        </p>

                                        <button
                                            type="button"
                                            disabled={saving}
                                            className="mt-3 text-sm font-medium text-red-600"
                                            onClick={() =>
                                                handleEndAssignment(
                                                    counter.assignment!.id
                                                )
                                            }
                                        >
                                          End Assignment
                                        </button>
                                      </>
                                  ) : (
                                      <div className="flex flex-col gap-3 sm:flex-row">
                                        <select
                                            className={input}
                                            aria-label="Select staff member"
                                            value={selectedStaff[counter.id] || ""}
                                            onChange={(event) =>
                                                setSelectedStaff((previous) => ({
                                                  ...previous,
                                                  [counter.id]: event.target.value,
                                                }))
                                            }
                                        >
                                          <option value="">Select Staff</option>

                                          {assignableMembers
                                              .filter(
                                                  (member) =>
                                                      !counters.some(
                                                          (item) =>
                                                              item.assignment?.staffUserId ===
                                                              member.userId
                                                      )
                                              )
                                              .map((member) => (
                                                  <option
                                                      key={member.id}
                                                      value={member.userId}
                                                  >
                                                    {member.firstName} {member.lastName}
                                                  </option>
                                              ))}
                                        </select>

                                        <button
                                            type="button"
                                            className={primary}
                                            disabled={
                                                saving || !selectedStaff[counter.id]
                                            }
                                            onClick={() =>
                                                handleAssignStaff(counter.id)
                                            }
                                        >
                                          Assign
                                        </button>
                                      </div>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-3">
                                  <button
                                      type="button"
                                      className={secondary}
                                      disabled={saving}
                                      onClick={() =>
                                          runAction(
                                              (token) =>
                                                  setCounterOpen(
                                                      counter.id,
                                                      !counter.isOpen,
                                                      token
                                                  ),
                                              counter.isOpen
                                                  ? "Counter closed."
                                                  : "Counter opened."
                                          )
                                      }
                                  >
                                    {counter.isOpen
                                        ? "Close Counter"
                                        : "Open Counter"}
                                  </button>

                                  <button
                                      type="button"
                                      className={secondary}
                                      disabled={saving}
                                      onClick={() => handleEditCounter(counter)}
                                  >
                                    Edit
                                  </button>

                                  <button
                                      type="button"
                                      className={danger}
                                      disabled={saving || !!counter.assignment}
                                      onClick={() => handleDeleteCounter(counter)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                          );
                        })}
                      </div>

                      {counters.length === 0 && (
                          <div className={card}>
                            <p className="text-center text-sm text-gray-500">
                              No counters created yet.
                            </p>
                          </div>
                      )}
                    </section>
                )}
              </>
          )}
        </div>
      </main>
  );
}