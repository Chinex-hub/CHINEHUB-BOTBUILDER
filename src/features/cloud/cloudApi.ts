import type { User } from "firebase/auth";

export interface CloudUserProfile {
  id: string;
  firebase_uid: string;
  email: string;
  display_name: string | null;
  account_status: "active" | "pending_verification" | "suspended" | "disabled";
  created_at: string;
  updated_at: string;
}

export interface CloudProfileResponse {
  profile: CloudUserProfile;
  auth: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
  };
}

async function readJsonSafely(res: Response): Promise<Record<string, unknown>> {
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as Record<string, unknown>;
  }
  const text = (await res.text()).trim();
  throw new Error(
    text
      ? `Server error (${res.status}): ${text.slice(0, 140)}`
      : `Server returned an empty response (${res.status}).`
  );
}

export async function syncCloudProfile(
  user: User,
  displayName?: string
): Promise<CloudProfileResponse> {
  const idToken = await user.getIdToken();
  const res = await fetch("/api/cloud/profile/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(displayName ? { displayName } : {}),
  });

  const data = await readJsonSafely(res);
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : "Could not synchronize your cloud profile."
    );
  }
  return data as unknown as CloudProfileResponse;
}

export async function fetchCloudMe(user: User): Promise<CloudProfileResponse> {
  const idToken = await user.getIdToken();
  const res = await fetch("/api/cloud/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  const data = await readJsonSafely(res);
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string" ? data.error : "Could not load your cloud profile."
    );
  }
  return data as unknown as CloudProfileResponse;
}
