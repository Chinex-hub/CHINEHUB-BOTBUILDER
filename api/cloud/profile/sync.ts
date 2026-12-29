import {
  authenticateRequest,
  extractAuthError,
} from "../../_lib/firebaseAdmin.js";
import {
  extractDbError,
  syncUserProfile,
} from "../../_lib/neonDb.js";

type Req = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

type Res = {
  status: (code: number) => Res;
  json: (data: unknown) => void;
};

function parseBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? (raw as Record<string, unknown>) : {};
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  let authUser;
  try {
    authUser = await authenticateRequest(req.headers);
  } catch (err) {
    const { status, message } = extractAuthError(err);
    res.status(status).json({ error: message });
    return;
  }

  if (!authUser.email) {
    res.status(400).json({ error: "Your account must include a valid email address." });
    return;
  }

  const body = parseBody(req.body);
  // Only displayName may be provided by client; identity is derived strictly from verified token
  const requestedDisplayName =
    typeof body.displayName === "string" ? body.displayName.trim().slice(0, 80) : null;

  try {
    const profile = await syncUserProfile({
      firebaseUid: authUser.uid,
      email: authUser.email,
      emailVerified: authUser.emailVerified,
      displayName: requestedDisplayName || authUser.displayName,
    });

    res.status(200).json({
      profile,
      auth: {
        uid: authUser.uid,
        email: authUser.email,
        emailVerified: authUser.emailVerified,
      },
    });
  } catch (err) {
    const { status, message } = extractDbError(err);
    res.status(status).json({ error: message });
  }
}
