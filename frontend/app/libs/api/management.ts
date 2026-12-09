import { fetchQueueApi } from "./client";

export interface ManagedQueue {
    id: string;
    organizationId: string;
    organizationName?: string;
    name: string;
    description: string;
    ticketPrefix: string;
    isOpen: boolean;
    createdAt: string;
}

export interface ManagedCounter {
    id: string;
    queueId: string;
    name: string;
    isOpen: boolean;
    createdAt: string;
}

export interface ManagedAssignment {
    id: string;
    counterId: string;
    staffUserId: string;
    staffName?: string | null;
    assignedAt: string;
    endedAt: string | null;
}

export interface CreateQueueData {
    organizationId: string;
    name: string;
    description: string;
    ticketPrefix: string;
}

export interface UpdateQueueData {
    name: string;
    description: string;
}

async function ensureSuccess(
    res: Response,
    action: string
): Promise<void> {
    if (!res.ok) {
        const message = await res.text();

        throw new Error(
            `${action}: ${message || `${res.status} ${res.statusText}`}`
        );
    }
}

// QUEUES

export async function getOrganizationQueues(
    organizationId: string,
    token: string
): Promise<ManagedQueue[]> {
    const res = await fetchQueueApi(
        `/api/queues?organizationId=${encodeURIComponent(organizationId)}`,
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch queues");

    return res.json();
}

export async function createQueue(
    data: CreateQueueData,
    token: string
): Promise<ManagedQueue> {
    const res = await fetchQueueApi(
        "/api/queues",
        {
            method: "POST",
            body: JSON.stringify(data),
        },
        token
    );

    await ensureSuccess(res, "Failed to create queue");

    return res.json();
}

export async function updateQueue(
    queueId: string,
    data: UpdateQueueData,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/queues/${queueId}`,
        {
            method: "PUT",
            body: JSON.stringify(data),
        },
        token
    );

    await ensureSuccess(res, "Failed to update queue");
}

export async function setQueueOpen(
    queueId: string,
    isOpen: boolean,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/queues/${queueId}/open`,
        {
            method: "PATCH",
            body: JSON.stringify({ isOpen }),
        },
        token
    );

    await ensureSuccess(res, "Failed to change queue status");
}

export async function deleteQueue(
    queueId: string,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/queues/${queueId}`,
        { method: "DELETE" },
        token
    );

    await ensureSuccess(res, "Failed to delete queue");
}

// COUNTERS

export async function getQueueCounters(
    queueId: string,
    token: string
): Promise<ManagedCounter[]> {
    const res = await fetchQueueApi(
        `/api/queues/${queueId}/counters`,
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch counters");

    return res.json();
}

export async function getCounter(
    counterId: string,
    token: string
): Promise<ManagedCounter> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}`,
        {},
        token
    );

    await ensureSuccess(res, "Failed to fetch counter");

    return res.json();
}

export async function createCounter(
    queueId: string,
    name: string,
    token: string
): Promise<ManagedCounter> {
    const res = await fetchQueueApi(
        `/api/queues/${queueId}/counters`,
        {
            method: "POST",
            body: JSON.stringify({ name }),
        },
        token
    );

    await ensureSuccess(res, "Failed to create counter");

    return res.json();
}

export async function updateCounter(
    counterId: string,
    name: string,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}`,
        {
            method: "PUT",
            body: JSON.stringify({ name }),
        },
        token
    );

    await ensureSuccess(res, "Failed to update counter");
}

export async function setCounterOpen(
    counterId: string,
    isOpen: boolean,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}/open`,
        {
            method: "PATCH",
            body: JSON.stringify({ isOpen }),
        },
        token
    );

    await ensureSuccess(res, "Failed to change counter status");
}

export async function deleteCounter(
    counterId: string,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}`,
        { method: "DELETE" },
        token
    );

    await ensureSuccess(res, "Failed to delete counter");
}

// COUNTER ASSIGNMENTS

export async function getActiveAssignmentByCounter(
    counterId: string,
    token: string
): Promise<ManagedAssignment | null> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}/assignments/active`,
        {},
        token
    );

    if (res.status === 404) {
        return null;
    }

    await ensureSuccess(res, "Failed to fetch active assignment");

    return res.json();
}

export async function assignStaffToCounter(
    counterId: string,
    staffUserId: string,
    token: string
): Promise<ManagedAssignment> {
    const res = await fetchQueueApi(
        `/api/counters/${counterId}/assignments`,
        {
            method: "POST",
            body: JSON.stringify({ staffUserId }),
        },
        token
    );

    await ensureSuccess(res, "Failed to assign staff");

    return res.json();
}

export async function endCounterAssignment(
    assignmentId: string,
    token: string
): Promise<void> {
    const res = await fetchQueueApi(
        `/api/counter-assignments/${assignmentId}/end`,
        { method: "PATCH" },
        token
    );

    await ensureSuccess(res, "Failed to end assignment");
}