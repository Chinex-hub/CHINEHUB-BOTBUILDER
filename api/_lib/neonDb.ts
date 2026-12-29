import pg from "pg";

const { Pool } = pg;

export type AccountStatus = "active" | "pending_verification" | "suspended" | "disabled";

export interface UserProfileRecord {
  id: string;
  firebase_uid: string;
  email: string;
  display_name: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export type DbHttpError = Error & { status: number };

function makeDbError(message: string, status: number, cause?: unknown): DbHttpError {
  const err = new Error(message, cause !== undefined ? { cause } : undefined) as DbHttpError;
  err.status = status;
  return err;
}

let cachedPool: pg.Pool | null = null;
let cachedConnectionString: string | null = null;

function isLocalConnection(connectionString: string): boolean {
  return (
    /^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1)(?::|\/)/i.test(connectionString) &&
    !/sslmode=require/i.test(connectionString)
  );
}

export function getDbPool(): pg.Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw makeDbError(
      "Database is not configured on the server. Set DATABASE_URL in your environment variables.",
      503
    );
  }

  if (cachedPool && cachedConnectionString === connectionString) {
    return cachedPool;
  }

  cachedConnectionString = connectionString;
  cachedPool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
    ssl: isLocalConnection(connectionString) ? false : { rejectUnauthorized: true },
  });

  cachedPool.on("error", (err) => {
    console.error("[neonDb] Idle client error:", err.message);
  });

  return cachedPool;
}

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, 80);
}

function mapUserRow(row: Record<string, unknown>): UserProfileRecord {
  return {
    id: String(row.id),
    firebase_uid: String(row.firebase_uid),
    email: String(row.email),
    display_name: row.display_name ? String(row.display_name) : null,
    account_status: (row.account_status as AccountStatus) || "active",
    created_at:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

/**
 * Atomic upsert of the authenticated user's profile.
 * Identity fields (firebaseUid, email, emailVerified) must ALWAYS come from a verified Firebase token.
 */
export async function syncUserProfile(params: {
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string | null;
}): Promise<UserProfileRecord> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw makeDbError("Authenticated account is missing a valid email address.", 400);
  }

  const cleanDisplayName = sanitizeDisplayName(params.displayName);
  const initialStatus: AccountStatus = params.emailVerified ? "active" : "pending_verification";

  try {
    return await withTransaction(async (client) => {
      const existingByUid = await client.query(
        `SELECT id, firebase_uid, email, display_name, account_status, created_at, updated_at
         FROM users
         WHERE firebase_uid = $1
         LIMIT 1`,
        [params.firebaseUid]
      );

      if (existingByUid.rowCount && existingByUid.rowCount > 0) {
        const current = existingByUid.rows[0] as Record<string, unknown>;
        const currentStatus = String(current.account_status);
        const nextStatus =
          currentStatus === "suspended" || currentStatus === "disabled"
            ? currentStatus
            : params.emailVerified
              ? "active"
              : "pending_verification";

        const updated = await client.query(
          `UPDATE users
           SET email = $2,
               display_name = COALESCE($3, display_name),
               account_status = $4,
               updated_at = NOW()
           WHERE firebase_uid = $1
           RETURNING id, firebase_uid, email, display_name, account_status, created_at, updated_at`,
          [params.firebaseUid, cleanEmail, cleanDisplayName, nextStatus]
        );
        return mapUserRow(updated.rows[0] as Record<string, unknown>);
      }

      const inserted = await client.query(
        `INSERT INTO users (firebase_uid, email, display_name, account_status)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (firebase_uid) DO UPDATE
         SET email = EXCLUDED.email,
             display_name = COALESCE(EXCLUDED.display_name, users.display_name),
             account_status = CASE
               WHEN users.account_status IN ('suspended', 'disabled') THEN users.account_status
               ELSE EXCLUDED.account_status
             END,
             updated_at = NOW()
         RETURNING id, firebase_uid, email, display_name, account_status, created_at, updated_at`,
        [params.firebaseUid, cleanEmail, cleanDisplayName, initialStatus]
      );
      return mapUserRow(inserted.rows[0] as Record<string, unknown>);
    });
  } catch (err) {
    throw normalizeDbError(err);
  }
}

export async function getUserProfileByFirebaseUid(
  firebaseUid: string
): Promise<UserProfileRecord | null> {
  try {
    const pool = getDbPool();
    const res = await pool.query(
      `SELECT id, firebase_uid, email, display_name, account_status, created_at, updated_at
       FROM users
       WHERE firebase_uid = $1
       LIMIT 1`,
      [firebaseUid]
    );

    if (!res.rowCount || res.rowCount === 0) {
      return null;
    }
    return mapUserRow(res.rows[0] as Record<string, unknown>);
  } catch (err) {
    throw normalizeDbError(err);
  }
}

function normalizeDbError(err: unknown): DbHttpError {
  if ((err as DbHttpError)?.status === 503 || (err as DbHttpError)?.status === 400) {
    return err as DbHttpError;
  }

  const pgErr = err as { code?: string; message?: string };
  console.error("[neonDb] Database error:", pgErr?.code || "", pgErr?.message || err);

  if (pgErr?.code === "42P01") {
    return makeDbError(
      "Database schema is not initialized yet. Run the database migration script first.",
      503,
      err
    );
  }
  if (pgErr?.code === "23505") {
    return makeDbError(
      "An account with this email address is already linked to another user.",
      409,
      err
    );
  }
  return makeDbError("Database request failed. Please try again later.", 500, err);
}

export function extractDbError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const status = typeof e?.status === "number" && e.status >= 400 && e.status < 600 ? e.status : 500;
  return {
    status,
    message: e?.message || "Unexpected database error.",
  };
}
