import { fetchProfileApi } from "./client";

// Backend UserRole enum:
// Visitor = 0, Staff = 1, OrganizationAdmin = 2, SuperAdmin = 3

export interface AdminProfile {
  id: string;
  clerkUserId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: number;
  createdAt: string;
}

export interface AdminOrganization {
  id: string;
  name: string;
  createdAt: string;
}

export interface OrganizationMembership {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  organizationId: string;
  organizationName: string;
  role: number;
  createdAt: string;
}

const STAFF_ROLE = 1;

async function getErrorMessage(res: Response): Promise<string> {
  const body = await res.text();
  return body || `${res.status} ${res.statusText}`;
}

async function ensureSuccess(res: Response, action: string): Promise<void> {
  if (!res.ok) {
    throw new Error(`${action}: ${await getErrorMessage(res)}`);
  }
}

// Retrieve the currently authenticated SmartQueue profile.
export async function getAdminProfile(
  token: string
): Promise<AdminProfile> {
  const res = await fetchProfileApi(
    "/api/userprofiles/me",
    {},
    token
  );

  if (!res.ok) {
    throw new Error(
      `Failed to fetch current profile: ${await getErrorMessage(res)}`
    );
  }

  return (await res.json()) as AdminProfile;
}

// Retrieve all organization memberships belonging to the current user.
export async function getMyOrganizationMemberships(
  profileId: string,
  token: string
): Promise<OrganizationMembership[]> {
  const res = await fetchProfileApi(
    `/api/OrganizationMemberships/user/${profileId}`,
    {},
    token
  );

  if (!res.ok) {
    throw new Error(
      `Failed to fetch your organization memberships: ${await getErrorMessage(res)}`
    );
  }

  return (await res.json()) as OrganizationMembership[];
}

// Retrieve one organization.
export async function getAdminOrganization(
  organizationId: string,
  token: string
): Promise<AdminOrganization> {
  const res = await fetchProfileApi(
    `/api/organizations/${organizationId}`,
    {},
    token
  );

  if (!res.ok) {
    throw new Error(
      `Failed to fetch organization: ${await getErrorMessage(res)}`
    );
  }

  return (await res.json()) as AdminOrganization;
}

// Retrieve all memberships belonging to one organization.
export async function getOrganizationStaff(
  organizationId: string,
  token: string
): Promise<OrganizationMembership[]> {
  const res = await fetchProfileApi(
    `/api/OrganizationMemberships/organization/${organizationId}`,
    {},
    token
  );

  if (!res.ok) {
    throw new Error(
      `Failed to fetch organization staff: ${await getErrorMessage(res)}`
    );
  }

  return (await res.json()) as OrganizationMembership[];
}

// Add an existing user profile to the organization as Staff.
// The target user must already exist in UserProfiles.
export async function addOrganizationStaff(
  userId: string,
  organizationId: string,
  token: string
): Promise<OrganizationMembership> {
  const res = await fetchProfileApi(
    "/api/OrganizationMemberships",
    {
      method: "POST",
      body: JSON.stringify({
        userId,
        organizationId,
        role: STAFF_ROLE,
      }),
    },
    token
  );

  if (!res.ok) {
    throw new Error(
      `Failed to add staff member: ${await getErrorMessage(res)}`
    );
  }

  return (await res.json()) as OrganizationMembership;
}

// Remove a Staff membership from the organization.
export async function removeOrganizationStaff(
  membershipId: string,
  token: string
): Promise<void> {
  const res = await fetchProfileApi(
    `/api/OrganizationMemberships/${membershipId}`,
    {
      method: "DELETE",
    },
    token
  );

  await ensureSuccess(res, "Failed to remove staff member");
}

// Update the organization's name.
export async function updateAdminOrganization(
  organizationId: string,
  name: string,
  token: string
): Promise<void> {
  const res = await fetchProfileApi(
    `/api/organizations/${organizationId}`,
    {
      method: "PUT",
      body: JSON.stringify({ name }),
    },
    token
  );

  await ensureSuccess(res, "Failed to update organization");
}
