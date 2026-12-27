import {
  extractApiError,
  parseBotIdea,
  parseRequestBody,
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
    const idea = typeof body.idea === "string" ? body.idea : "";
    if (!idea.trim()) {
      res.status(400).json({ error: "Please describe your trading bot idea first." });
      return;
    }

    const result = await parseBotIdea(idea);
    res.status(200).json(result);
  } catch (err) {
    console.error("[/api/bots/parse-idea]", err);
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
}
