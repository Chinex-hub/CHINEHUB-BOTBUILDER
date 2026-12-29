import {
  authenticateRequest,
  extractAuthError,
} from "../_lib/firebaseAdmin.js";
import {
  extractDbError,
  getUserProfileByFirebaseUid,
} from "../_lib/neonDb.js";

type Req = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};

type Res = {
  status: (code: number) => Res;
  json: (data: unknown) => void;
};

export default async function handler(req: Req, res: Res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method not allowed. Use GET." });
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

  try {
    const profile = await getUserProfileByFirebaseUid(authUser.uid);
    if (!profile) {
      res.status(404).json({
        error: "Profile not found. Sync your profile first using POST /api/cloud/profile/sync.",
      });
      return;
    }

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
