import { fetchProfileApi } from "./client";

import type {
    AdminProfile,
    AdminOrganization,
    OrganizationMembership,
} from "./admin";

export enum UserRole {
    Visitor = 0,
    Staff = 1,
    OrganizationAdmin = 2,
    SuperAdmin = 3,
}

async function ensureSuccess(
    res: Response,
    action: string
): Promise<void> {
    if (!res.ok) {
        const body = await res.text();

        throw new Error(
            `${action}: ${body || `${res.status} ${res.statusText}`}`
        );
    }
}

// ORGANIZATIONS

export async function getAllOrganizations(
    token: string
): Promise<AdminOrganization[]> {
    const res = await fetchProfileApi(
        "/api/organizations",
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch organizations");

    return res.json();
}

export async function createOrganization(
    name: string,
    token: string
): Promise<AdminOrganization> {
    const res = await fetchProfileApi(
        "/api/organizations",
        {
            method: "POST",
            body: JSON.stringify({ name }),
        },
        token
    );

    await ensureSuccess(res, "Failed to create organization");

    return res.json();
}

export async function updateOrganization(
    id: string,
    name: string,
    token: string
): Promise<void> {
    const res = await fetchProfileApi(
        `/api/organizations/${id}`,
        {
            method: "PUT",
            body: JSON.stringify({ name }),
        },
        token
    );

    await ensureSuccess(res, "Failed to update organization");
}

export async function deleteOrganization(
    id: string,
    token: string
): Promise<void> {
    const res = await fetchProfileApi(
        `/api/organizations/${id}`,
        { method: "DELETE" },
        token
    );

    await ensureSuccess(res, "Failed to delete organization");
}

// USERS

export async function getAllUsers(
    token: string
): Promise<AdminProfile[]> {
    const res = await fetchProfileApi(
        "/api/userprofiles",
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch users");

    return res.json();
}

export async function updateGlobalRole(
    userId: string,
    role: UserRole.Visitor | UserRole.SuperAdmin,
    token: string
): Promise<void> {
    const res = await fetchProfileApi(
        `/api/userprofiles/${userId}/role`,
        {
            method: "PATCH",
            body: JSON.stringify({ role }),
        },
        token
    );

    await ensureSuccess(res, "Failed to update global role");
}

// ORGANIZATION MEMBERSHIPS

export async function getAllMemberships(
    token: string
): Promise<OrganizationMembership[]> {
    const res = await fetchProfileApi(
        "/api/OrganizationMemberships",
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch memberships");

    return res.json();
}

export async function createMembership(
    userId: string,
    organizationId: string,
    role: UserRole.Staff | UserRole.OrganizationAdmin,
    token: string
): Promise<OrganizationMembership> {
    const res = await fetchProfileApi(
        "/api/OrganizationMemberships",
        {
            method: "POST",
            body: JSON.stringify({
                userId,
                organizationId,
                role,
            }),
        },
        token
    );

    await ensureSuccess(res, "Failed to create membership");

    return res.json();
}

export async function updateMembershipRole(
    membershipId: string,
    role: UserRole.Staff | UserRole.OrganizationAdmin,
    token: string
): Promise<void> {
    const res = await fetchProfileApi(
        `/api/OrganizationMemberships/${membershipId}/role`,
        {
            method: "PUT",
            body: JSON.stringify({ role }),
        },
        token
    );

    await ensureSuccess(res, "Failed to update membership role");
}

export async function deleteMembership(
    membershipId: string,
    token: string
): Promise<void> {
    const res = await fetchProfileApi(
        `/api/OrganizationMemberships/${membershipId}`,
        { method: "DELETE" },
        token
    );

    await ensureSuccess(res, "Failed to delete membership");
}