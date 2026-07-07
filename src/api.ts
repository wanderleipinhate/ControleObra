import type { DashboardData, User, Work, WorkUpdate } from "./types";

const API_BASE = "/api";

type RequestOptions = {
  method?: string;
  token?: string | null;
  body?: unknown;
};

async function request<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${url}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(errorBody?.message || "Ocorreu um erro ao comunicar com o servidor.");
  }

  return response.json() as Promise<T>;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: { username, password },
    }),
  me: (token: string) => request<{ user: User }>("/auth/me", { token }),
  dashboard: (token: string) => request<DashboardData>("/dashboard", { token }),
  works: (token: string) => request<{ works: Work[] }>("/works", { token }),
  workDetails: (token: string, workId: string) =>
    request<{ work: Work; updates: WorkUpdate[] }>(`/works/${workId}`, { token }),
  createWork: (
    token: string,
    payload: Omit<
      Work,
      "id" | "createdAt" | "updatedAt" | "createdByUserId" | "createdByName" | "updateCount" | "photoCount" | "lastUpdate"
    >,
  ) =>
    request<{ work: Work }>("/works", {
      method: "POST",
      token,
      body: payload,
    }),
  updateWork: (
    token: string,
    workId: string,
    payload: Omit<
      Work,
      "id" | "createdAt" | "updatedAt" | "createdByUserId" | "createdByName" | "updateCount" | "photoCount" | "lastUpdate"
    >,
  ) =>
    request<{ work: Work }>(`/works/${workId}`, {
      method: "PUT",
      token,
      body: payload,
    }),
  deleteWork: (token: string, workId: string) =>
    request<{ success: true }>(`/works/${workId}`, {
      method: "DELETE",
      token,
    }),
  createUpdate: (
    token: string,
    workId: string,
    payload: Pick<WorkUpdate, "date" | "summary" | "blocker" | "nextStep" | "progress" | "photos">,
  ) =>
    request<{ update: WorkUpdate }>(`/works/${workId}/updates`, {
      method: "POST",
      token,
      body: payload,
    }),
  users: (token: string) => request<{ users: User[] }>("/users", { token }),
  createUser: (
    token: string,
    payload: { name: string; username: string; password: string; role: "admin" | "operador" },
  ) =>
    request<{ user: User }>("/users", {
      method: "POST",
      token,
      body: payload,
    }),
  patchUser: (
    token: string,
    userId: string,
    payload: Partial<Pick<User, "active" | "role" | "name" | "username">>,
  ) =>
    request<{ user: User }>(`/users/${userId}`, {
      method: "PATCH",
      token,
      body: payload,
    }),
  resetUserPassword: (token: string, userId: string, password: string) =>
    request<{ success: true }>(`/users/${userId}/reset-password`, {
      method: "POST",
      token,
      body: { password },
    }),
  deleteUser: (token: string, userId: string) =>
    request<{ success: true }>(`/users/${userId}`, {
      method: "DELETE",
      token,
    }),
};
