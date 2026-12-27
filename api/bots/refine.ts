import {
  extractApiError,
  parseRequestBody,
  refineBotCode,
  type ServerlessReq,
  type ServerlessRes,
} from "../_lib/botService.js";

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  try {
    const body = parseRequestBody(req.body);
    const instruction = typeof body.instruction === "string" ? body.instruction : "";
    if (!instruction.trim()) {
      res.status(400).json({ error: "Please enter a modification instruction." });
      return;
    }

    const result = await refineBotCode(body);
    res.status(200).json(result);
  } catch (err) {
    console.error("[/api/bots/refine]", err);
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
}
