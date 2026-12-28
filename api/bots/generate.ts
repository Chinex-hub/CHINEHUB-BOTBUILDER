import {
  extractApiError,
  generateBotCode,
  parseRequestBody,
  streamBotCode,
  type ServerlessReq,
  type ServerlessRes,
} from "../_lib/botService.js";

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  const body = parseRequestBody(req.body);
  const acceptHeader = req.headers?.accept;
  const acceptStr = Array.isArray(acceptHeader) ? acceptHeader.join(",") : acceptHeader || "";
  const wantsStream =
    Boolean(body.stream) || acceptStr.includes("application/x-ndjson");

  if (wantsStream && typeof res.write === "function" && typeof res.end === "function") {
    res.statusCode = 200;
    res.setHeader?.("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader?.("Cache-Control", "no-cache, no-transform");
    res.setHeader?.("Connection", "keep-alive");
    res.setHeader?.("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const send = (payload: unknown) => {
      res.write?.(`${JSON.stringify(payload)}\n`);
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
    res.status(200).json(result);
  } catch (err) {
    console.error("[/api/bots/generate]", err);
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
}
