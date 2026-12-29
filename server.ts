import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractApiError,
  generateBotCode,
  parseBotIdea,
  refineBotCode,
  streamBotCode,
} from "./api/_lib/botService.ts";
import {
  requireFirebaseAuth,
  type ExpressLikeReq,
} from "./api/_lib/firebaseAdmin.ts";
import {
  extractDbError,
  getUserProfileByFirebaseUid,
  syncUserProfile,
} from "./api/_lib/neonDb.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf("--port");
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();
const isProd = process.env.NODE_ENV === "production";

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Generate complete MT5 (.mq5) and/or MT4 (.mq4) Expert Advisor code
  app.post("/api/bots/generate", async (req, res) => {
    const body = req.body ?? {};
    const acceptStr = req.headers.accept || "";
    const wantsStream = Boolean(body.stream) || acceptStr.includes("application/x-ndjson");

    if (wantsStream) {
      res.status(200);
      res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();

      const send = (payload: unknown) => {
        res.write(`${JSON.stringify(payload)}\n`);
      };

      const startedAt = Date.now();
      let lastProgressAt = startedAt;
      const heartbeat = setInterval(() => {
        if (Date.now() - lastProgressAt >= 4000) {
          const secs = Math.floor((Date.now() - startedAt) / 1000);
          send({ type: "status", message: `Generating your bot... (${secs}s)` });
        }
      }, 4000);

      try {
        const result = await streamBotCode(body, (ev) => {
          if (ev.type === "progress") lastProgressAt = Date.now();
          send(ev);
        });
        send({ type: "result", data: result });
      } catch (err) {
        console.error("[/api/bots/generate stream]", err);
        const { status, message } = extractApiError(err);
        send({ type: "error", status, error: message });
      } finally {
        clearInterval(heartbeat);
        res.end();
      }
      return;
    }

    try {
      const result = await generateBotCode(body);
      res.json(result);
    } catch (err) {
      console.error("[/api/bots/generate]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Parse a plain-English idea into structured Step 1–4 builder configuration
  app.post("/api/bots/parse-idea", async (req, res) => {
    try {
      const idea = typeof req.body?.idea === "string" ? req.body.idea : "";
      if (!idea.trim()) {
        res.status(400).json({ error: "Please describe your trading bot idea first." });
        return;
      }

      const parsed = await parseBotIdea(idea);
      res.json(parsed);
    } catch (err) {
      console.error("[/api/bots/parse-idea]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Refine existing generated MQL5/MQL4 code via natural-language instructions
  app.post("/api/bots/refine", async (req, res) => {
    try {
      const instruction = typeof req.body?.instruction === "string" ? req.body.instruction : "";
      if (!instruction.trim()) {
        res.status(400).json({ error: "Please enter a modification instruction." });
        return;
      }

      const updated = await refineBotCode(req.body ?? {});
      res.json(updated);
    } catch (err) {
      console.error("[/api/bots/refine]", err);
      const { status, message } = extractApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Protected CHINEX CLOUD profile sync (derives user identity strictly from verified token)
  app.post("/api/cloud/profile/sync", requireFirebaseAuth, async (req, res) => {
    const authUser = (req as unknown as ExpressLikeReq).authUser;
    if (!authUser || !authUser.email) {
      res.status(400).json({ error: "Your account must include a valid email address." });
      return;
    }

    const requestedDisplayName =
      typeof req.body?.displayName === "string"
        ? req.body.displayName.trim().slice(0, 80)
        : null;

    try {
      const profile = await syncUserProfile({
        firebaseUid: authUser.uid,
        email: authUser.email,
        emailVerified: authUser.emailVerified,
        displayName: requestedDisplayName || authUser.displayName,
      });

      res.json({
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
  });

  // Protected CHINEX CLOUD current user profile lookup
  app.get("/api/cloud/me", requireFirebaseAuth, async (req, res) => {
    const authUser = (req as unknown as ExpressLikeReq).authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required." });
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

      res.json({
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
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CHINEXHUB server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
