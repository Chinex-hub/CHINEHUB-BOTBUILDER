import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";

export interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
}

export type AuthHttpError = Error & { status: number };

function makeAuthError(message: string, status: number): AuthHttpError {
  const err = new Error(message) as AuthHttpError;
  err.status = status;
  return err;
}

function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId) {
    throw makeAuthError(
      "Firebase Admin is not configured on the server. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.",
      503
    );
  }

  if (clientEmail && rawPrivateKey) {
    const privateKey = rawPrivateKey.replace(/\\n/g, "\n");
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
  }

  // Fallback for ID-token cryptographic verification using projectId only (no IAM required)
  return initializeApp({ projectId });
}

export function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  const rawHeader = headers?.authorization ?? headers?.Authorization;
  const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!headerValue || typeof headerValue !== "string") {
    return null;
  }

  const match = headerValue.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || !match[1]) {
    return null;
  }
  return match[1].trim();
}

function mapDecodedToken(decoded: DecodedIdToken): VerifiedAuthUser {
  if (!decoded.uid || typeof decoded.uid !== "string") {
    throw makeAuthError("Authentication token is missing a valid user identity.", 401);
  }
  return {
    uid: decoded.uid,
    email: typeof decoded.email === "string" ? decoded.email.trim().toLowerCase() : null,
    emailVerified: Boolean(decoded.email_verified),
    displayName: typeof decoded.name === "string" && decoded.name.trim() ? decoded.name.trim() : null,
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthUser> {
  if (!token || typeof token !== "string" || token.length < 20) {
    throw makeAuthError("Invalid authentication token.", 401);
  }

  const app = getFirebaseAdminApp();
  const auth = getAuth(app);

  // Use revocation checking when full service-account credentials are configured
  const checkRevoked = Boolean(
    process.env.FIREBASE_CLIENT_EMAIL?.trim() && process.env.FIREBASE_PRIVATE_KEY
  );

  try {
    const decoded = await auth.verifyIdToken(token, checkRevoked);
    return mapDecodedToken(decoded);
  } catch (err) {
    const code = (err as { code?: string })?.code || "";
    if (code === "auth/id-token-expired") {
      throw makeAuthError("Your session has expired. Please sign in again.", 401);
    }
    if (code === "auth/id-token-revoked") {
      throw makeAuthError("Your session has been revoked. Please sign in again.", 401);
    }
    if (code === "auth/user-disabled") {
      throw makeAuthError("This account has been disabled.", 403);
    }
    if (code === "auth/argument-error" || code === "auth/invalid-id-token") {
      throw makeAuthError("Invalid authentication token.", 401);
    }
    if ((err as AuthHttpError)?.status === 503) {
      throw err;
    }
    throw makeAuthError("Authentication failed. Please sign in again.", 401);
  }
}

export async function authenticateRequest(
  headers?: Record<string, string | string[] | undefined>
): Promise<VerifiedAuthUser> {
  const token = extractBearerToken(headers);
  if (!token) {
    throw makeAuthError("Authentication required. Missing Bearer token.", 401);
  }
  return verifyFirebaseIdToken(token);
}

export function extractAuthError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === "number" && e.status >= 400 && e.status < 600 ? e.status : 401;
  const message = e?.message || "Unauthorized request.";
  return { status, message };
}

export type ExpressLikeReq = {
  headers?: Record<string, string | string[] | undefined>;
  authUser?: VerifiedAuthUser;
};

export type ExpressLikeRes = {
  status: (code: number) => ExpressLikeRes;
  json: (data: unknown) => void;
};

/**
 * Reusable Express middleware enforcing Firebase ID token verification.
 * Always derives req.authUser from the verified token — never from request body.
 */
export async function requireFirebaseAuth(
  req: ExpressLikeReq,
  res: ExpressLikeRes,
  next: () => void
): Promise<void> {
  try {
    req.authUser = await authenticateRequest(req.headers);
    next();
  } catch (err) {
    const { status, message } = extractAuthError(err);
    res.status(status).json({ error: message });
  }
}
