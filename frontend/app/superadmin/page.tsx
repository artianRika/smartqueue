"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import {
    Building2,
    Users,
    ShieldCheck,
    RefreshCw,
    Pencil,
    Trash2,
} from "lucide-react";

import {
    getAdminProfile,
    type AdminProfile,
    type AdminOrganization,
    type OrganizationMembership,
} from "@/app/libs/api/admin";

import {
    UserRole,
    getAllOrganizations,
    createOrganization,
    updateOrganization,
    deleteOrganization,
    getAllUsers,
    updateGlobalRole,
    getAllMemberships,
    createMembership,
    updateMembershipRole,
    deleteMembership,
} from "@/app/libs/api/superadmin";

type Tab = "organizations" | "users" | "memberships";

const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

const buttonClass =
    "rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer";

export default function SuperAdminPage() {
    const { isLoaded, isSignedIn, getToken } = useAuth();
    const router = useRouter();

    const [profile, setProfile] = useState<AdminProfile | null>(null);

    const [organizations, setOrganizations] =
        useState<AdminOrganization[]>([]);

    const [users, setUsers] = useState<AdminProfile[]>([]);

    const [memberships, setMemberships] =
        useState<OrganizationMembership[]>([]);

    const [activeTab, setActiveTab] =
        useState<Tab>("organizations");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    // Organization form
    const [organizationName, setOrganizationName] = useState("");
    const [editingOrganizationId, setEditingOrganizationId] =
        useState<string | null>(null);

    // Membership form
    const [selectedUserId, setSelectedUserId] = useState("");
    const [selectedOrganizationId, setSelectedOrganizationId] =
        useState("");

    const [selectedRole, setSelectedRole] = useState<
        UserRole.Staff | UserRole.OrganizationAdmin
    >(UserRole.OrganizationAdmin);

    // User search
    const [search, setSearch] = useState("");

    // Redirect unauthenticated users.
    useEffect(() => {
        if (isLoaded && !isSignedIn) {
            router.replace("/auth");
        }
    }, [isLoaded, isSignedIn, router]);

    // Load dashboard data.
    useEffect(() => {
        if (!isLoaded || !isSignedIn) return;

        let cancelled = false;

        async function loadDashboard() {
            setLoading(true);
            setError("");

            try {
                const token = await getToken();

                if (!token) {
                    throw new Error("Authentication token is missing.");
                }

                const currentProfile = await getAdminProfile(token);

                if (cancelled) return;

                setProfile(currentProfile);

                if (currentProfile.role !== UserRole.SuperAdmin) {
                    setOrganizations([]);
                    setUsers([]);
                    setMemberships([]);
                    setError("Access denied. SuperAdmin role is required.");
                    return;
                }

                const [organizationData, userData, membershipData] =
                    await Promise.all([
                        getAllOrganizations(token),
                        getAllUsers(token),
                        getAllMemberships(token),
                    ]);

                if (cancelled) return;

                setOrganizations(organizationData);
                setUsers(userData);
                setMemberships(membershipData);
            } catch (err) {
                if (!cancelled) {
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

        loadDashboard();

        return () => {
            cancelled = true;
        };
    }, [isLoaded, isSignedIn, getToken, refreshKey]);

    // Shared handler for create, update and delete operations.
    async function runAction(
        action: (token: string) => Promise<unknown>,
        successMessage: string
    ): Promise<boolean> {
        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const token = await getToken();

            if (!token) {
                throw new Error("Authentication token is missing.");
            }

            await action(token);

            setSuccess(successMessage);
            setRefreshKey((value) => value + 1);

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

    // ORGANIZATION HANDLERS

    async function handleSaveOrganization(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        const name = organizationName.trim();

        if (!name) return;

        const saved = await runAction(
            (token) =>
                editingOrganizationId
                    ? updateOrganization(editingOrganizationId, name, token)
                    : createOrganization(name, token),

            editingOrganizationId
                ? "Organization updated successfully."
                : "Organization created successfully."
        );

        if (saved) {
            setOrganizationName("");
            setEditingOrganizationId(null);
        }
    }

    function handleEditOrganization(
        organization: AdminOrganization
    ) {
        setEditingOrganizationId(organization.id);
        setOrganizationName(organization.name);
    }

    async function handleDeleteOrganization(
        organization: AdminOrganization
    ) {
        if (
            !window.confirm(
                `Delete "${organization.name}"? This may affect its memberships and related resources.`
            )
        ) {
            return;
        }

        await runAction(
            (token) => deleteOrganization(organization.id, token),
            "Organization deleted successfully."
        );
    }

    // USER HANDLERS

    async function handleGlobalRoleChange(
        user: AdminProfile,
        role: UserRole.Visitor | UserRole.SuperAdmin
    ) {
        if (user.id === profile?.id || user.role === role) return;

        if (
            !window.confirm(
                `Change the global role of ${user.firstName} ${user.lastName}?`
            )
        ) {
            return;
        }

        await runAction(
            (token) => updateGlobalRole(user.id, role, token),
            "Global role updated successfully."
        );
    }

    // MEMBERSHIP HANDLERS

    async function handleCreateMembership(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        if (!selectedUserId || !selectedOrganizationId) return;

        const created = await runAction(
            (token) =>
                createMembership(
                    selectedUserId,
                    selectedOrganizationId,
                    selectedRole,
                    token
                ),
            "Organization membership created successfully."
        );

        if (created) {
            setSelectedUserId("");
        }
    }

    async function handleMembershipRoleChange(
        membershipId: string,
        role: UserRole.Staff | UserRole.OrganizationAdmin
    ) {
        await runAction(
            (token) => updateMembershipRole(membershipId, role, token),
            "Membership role updated successfully."
        );
    }

    async function handleDeleteMembership(
        membershipId: string
    ) {
        if (!window.confirm("Remove this organization membership?")) {
            return;
        }

        await runAction(
            (token) => deleteMembership(membershipId, token),
            "Membership removed successfully."
        );
    }

    const filteredUsers = users.filter((user) => {
        const query = search.trim().toLowerCase();

        return `${user.firstName} ${user.lastName} ${user.email}`
            .toLowerCase()
            .includes(query);
    });

    const organizationAdminCount = memberships.filter(
        (membership) =>
            membership.role === UserRole.OrganizationAdmin
    ).length;

    if (!isLoaded || !isSignedIn || loading) {
        return (
            <main className="p-8 text-center text-gray-600">
                Loading SuperAdmin dashboard...
            </main>
        );
    }

    if (profile?.role !== UserRole.SuperAdmin) {
        return (
            <main className="mx-auto max-w-xl p-8">
                <div className="rounded-xl border border-red-200 bg-red-50 p-6">
                    <h1 className="text-xl font-bold text-red-800">
                        Access denied
                    </h1>

                    <p className="mt-2 text-sm text-red-700">
                        {error || "SuperAdmin permissions are required."}
                    </p>
                </div>
            </main>
        );
    }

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
                            SuperAdmin Dashboard
                        </h1>

                        <p className="mt-2 text-gray-600">
                            Welcome, {profile.firstName} {profile.lastName}
                        </p>
                    </div>

                    <button
                        onClick={() => setRefreshKey((value) => value + 1)}
                        disabled={saving}
                        className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-100"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                    </button>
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

                {/* OVERVIEW */}

                <section className="mb-8 grid gap-4 sm:grid-cols-3">
                    {[
                        {
                            label: "Organizations",
                            value: organizations.length,
                            Icon: Building2,
                        },
                        {
                            label: "Registered Users",
                            value: users.length,
                            Icon: Users,
                        },
                        {
                            label: "Admin Memberships",
                            value: organizationAdminCount,
                            Icon: ShieldCheck,
                        },
                    ].map(({ label, value, Icon }) => (
                        <div
                            key={label}
                            className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-6"
                        >
                            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
                                <Icon className="h-6 w-6" />
                            </div>

                            <div>
                                <p className="text-sm text-gray-500">{label}</p>
                                <p className="text-3xl font-bold">{value}</p>
                            </div>
                        </div>
                    ))}
                </section>

                {/* TABS */}

                <nav className="mb-6 flex gap-2 overflow-x-auto border-b border-gray-200">
                    {(["organizations", "users", "memberships"] as Tab[]).map(
                        (tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`border-b-2 px-5 py-3 text-sm font-medium capitalize cursor-pointer ${
                                    activeTab === tab
                                        ? "border-blue-600 text-blue-600"
                                        : "border-transparent text-gray-500 hover:text-gray-900"
                                }`}
                            >
                                {tab}
                            </button>
                        )
                    )}
                </nav>

                {/* ORGANIZATIONS TAB */}

                {activeTab === "organizations" && (
                    <section className="space-y-6">

                        <div className="rounded-xl border border-gray-200 bg-white p-6">
                            <h2 className="mb-4 text-lg font-semibold">
                                {editingOrganizationId
                                    ? "Edit Organization"
                                    : "Create Organization"}
                            </h2>

                            <form
                                onSubmit={handleSaveOrganization}
                                className="flex flex-col gap-3 sm:flex-row"
                            >
                                <input
                                    className={inputClass}
                                    placeholder="Organization name"
                                    aria-label="Organization name"
                                    value={organizationName}
                                    onChange={(event) =>
                                        setOrganizationName(event.target.value)
                                    }
                                    maxLength={200}
                                    required
                                />

                                <button
                                    type="submit"
                                    disabled={saving || !organizationName.trim()}
                                    className={`${buttonClass} whitespace-nowrap`}
                                >
                                    {editingOrganizationId
                                        ? "Save Changes"
                                        : "Create Organization"}
                                </button>

                                {editingOrganizationId && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditingOrganizationId(null);
                                            setOrganizationName("");
                                        }}
                                        className="rounded-lg border border-gray-300 px-4 py-2 text-sm"
                                    >
                                        Cancel
                                    </button>
                                )}
                            </form>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-6">
                            <h2 className="mb-5 text-lg font-semibold">
                                All Organizations
                            </h2>

                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-gray-200 text-gray-500">
                                <tr>
                                    <th className="py-3">Name</th>
                                    <th className="py-3">Members</th>
                                    <th className="py-3">Created</th>
                                    <th className="py-3 text-right">Actions</th>
                                </tr>
                                </thead>

                                <tbody>
                                {organizations.map((organization) => (
                                    <tr
                                        key={organization.id}
                                        className="border-b border-gray-100"
                                    >
                                        <td className="py-4 font-medium">
                                            {organization.name}
                                        </td>

                                        <td className="py-4">
                                            {
                                                memberships.filter(
                                                    (member) =>
                                                        member.organizationId === organization.id
                                                ).length
                                            }
                                        </td>

                                        <td className="py-4 text-gray-500">
                                            {new Date(
                                                organization.createdAt
                                            ).toLocaleDateString()}
                                        </td>

                                        <td className="py-4">
                                            <div className="flex justify-end gap-4">
                                                <button
                                                    onClick={() =>
                                                        handleEditOrganization(organization)
                                                    }
                                                    disabled={saving}
                                                    aria-label="Edit organization"
                                                    className="text-blue-600 hover:text-blue-800"
                                                >
                                                    <Pencil className="h-4 w-4" />
                                                </button>

                                                <button
                                                    onClick={() =>
                                                        handleDeleteOrganization(organization)
                                                    }
                                                    disabled={saving}
                                                    aria-label="Delete organization"
                                                    className="text-red-600 hover:text-red-800"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>

                            {organizations.length === 0 && (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    No organizations created yet.
                                </p>
                            )}
                        </div>
                    </section>
                )}

                {/* USERS TAB */}

                {activeTab === "users" && (
                    <section className="rounded-xl border border-gray-200 bg-white p-6">

                        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                            <h2 className="text-lg font-semibold">
                                Registered Users
                            </h2>

                            <input
                                className={`${inputClass} sm:max-w-xs`}
                                placeholder="Search by name or email..."
                                aria-label="Search users"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                            />
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-gray-200 text-gray-500">
                                <tr>
                                    <th className="py-3">Name</th>
                                    <th className="py-3">Email</th>
                                    <th className="py-3">Global Role</th>
                                    <th className="py-3">Memberships</th>
                                </tr>
                                </thead>

                                <tbody>
                                {filteredUsers.map((user) => (
                                    <tr
                                        key={user.id}
                                        className="border-b border-gray-100"
                                    >
                                        <td className="py-4 pr-4 font-medium">
                                            {user.firstName} {user.lastName}

                                            {user.id === profile.id && (
                                                <span className="ml-2 text-xs text-gray-500">
                            (You)
                          </span>
                                            )}
                                        </td>

                                        <td className="py-4 pr-4 text-gray-600">
                                            {user.email}
                                        </td>

                                        <td className="py-4 pr-4">
                                            <select
                                                className={inputClass}
                                                aria-label={`Global role of ${user.firstName}`}
                                                value={user.role}
                                                disabled={saving || user.id === profile.id}
                                                onChange={(event) =>
                                                    handleGlobalRoleChange(
                                                        user,
                                                        Number(event.target.value) as
                                                            | UserRole.Visitor
                                                            | UserRole.SuperAdmin
                                                    )
                                                }
                                            >
                                                <option value={UserRole.Visitor}>
                                                    Visitor
                                                </option>

                                                <option value={UserRole.SuperAdmin}>
                                                    SuperAdmin
                                                </option>
                                            </select>
                                        </td>

                                        <td className="py-4">
                                            {
                                                memberships.filter(
                                                    (member) => member.userId === user.id
                                                ).length
                                            }
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>

                            {filteredUsers.length === 0 && (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    No users found.
                                </p>
                            )}
                        </div>
                    </section>
                )}

                {/* MEMBERSHIPS TAB */}

                {activeTab === "memberships" && (
                    <section className="space-y-6">

                        <div className="rounded-xl border border-gray-200 bg-white p-6">
                            <h2 className="mb-2 text-lg font-semibold">
                                Assign Organization Role
                            </h2>

                            <p className="mb-5 text-sm text-gray-500">
                                Assign an existing user as Staff or OrganizationAdmin.
                            </p>

                            <form
                                onSubmit={handleCreateMembership}
                                className="grid gap-4 md:grid-cols-3"
                            >
                                <div>
                                    <label className="mb-2 block text-sm font-medium">
                                        User
                                    </label>

                                    <select
                                        className={inputClass}
                                        aria-label="Select user"
                                        value={selectedUserId}
                                        onChange={(event) =>
                                            setSelectedUserId(event.target.value)
                                        }
                                        required
                                    >
                                        <option value="">Select a user</option>

                                        {users.map((user) => (
                                            <option key={user.id} value={user.id}>
                                                {user.firstName} {user.lastName} — {user.email}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium">
                                        Organization
                                    </label>

                                    <select
                                        className={inputClass}
                                        aria-label="Select organization"
                                        value={selectedOrganizationId}
                                        onChange={(event) =>
                                            setSelectedOrganizationId(event.target.value)
                                        }
                                        required
                                    >
                                        <option value="">Select an organization</option>

                                        {organizations.map((organization) => (
                                            <option
                                                key={organization.id}
                                                value={organization.id}
                                            >
                                                {organization.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium">
                                        Organization Role
                                    </label>

                                    <select
                                        className={inputClass}
                                        aria-label="Select organization role"
                                        value={selectedRole}
                                        onChange={(event) =>
                                            setSelectedRole(
                                                Number(event.target.value) as
                                                    | UserRole.Staff
                                                    | UserRole.OrganizationAdmin
                                            )
                                        }
                                    >
                                        <option value={UserRole.Staff}>
                                            Staff
                                        </option>

                                        <option value={UserRole.OrganizationAdmin}>
                                            OrganizationAdmin
                                        </option>
                                    </select>
                                </div>

                                <div className="md:col-span-3">
                                    <button
                                        type="submit"
                                        className={buttonClass}
                                        disabled={
                                            saving ||
                                            !selectedUserId ||
                                            !selectedOrganizationId
                                        }
                                    >
                                        Assign Membership
                                    </button>
                                </div>
                            </form>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white p-6">
                            <h2 className="mb-5 text-lg font-semibold">
                                All Organization Memberships
                            </h2>

                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-gray-200 text-gray-500">
                                <tr>
                                    <th className="py-3">User</th>
                                    <th className="py-3">Organization</th>
                                    <th className="py-3">Role</th>
                                    <th className="py-3 text-right">Action</th>
                                </tr>
                                </thead>

                                <tbody>
                                {memberships.map((membership) => (
                                    <tr
                                        key={membership.id}
                                        className="border-b border-gray-100"
                                    >
                                        <td className="py-4 pr-4">
                                            <p className="font-medium">
                                                {membership.firstName} {membership.lastName}
                                            </p>

                                            <p className="text-xs text-gray-500">
                                                {membership.email}
                                            </p>
                                        </td>

                                        <td className="py-4 pr-4">
                                            {membership.organizationName}
                                        </td>

                                        <td className="py-4 pr-4">
                                            <select
                                                className={inputClass}
                                                aria-label="Change membership role"
                                                value={membership.role}
                                                disabled={saving}
                                                onChange={(event) =>
                                                    handleMembershipRoleChange(
                                                        membership.id,
                                                        Number(event.target.value) as
                                                            | UserRole.Staff
                                                            | UserRole.OrganizationAdmin
                                                    )
                                                }
                                            >
                                                {membership.role === UserRole.Visitor && (
                                                    <option value={UserRole.Visitor} disabled>
                                                        Visitor
                                                    </option>
                                                )}

                                                <option value={UserRole.Staff}>
                                                    Staff
                                                </option>

                                                <option value={UserRole.OrganizationAdmin}>
                                                    OrganizationAdmin
                                                </option>
                                            </select>
                                        </td>

                                        <td className="py-4 text-right">
                                            <button
                                                onClick={() =>
                                                    handleDeleteMembership(membership.id)
                                                }
                                                disabled={saving}
                                                className="font-medium text-red-600 hover:text-red-800"
                                            >
                                                Remove
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>

                            {memberships.length === 0 && (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    No organization memberships yet.
                                </p>
                            )}
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}