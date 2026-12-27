import {
  extractApiError,
  generateBotCode,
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
    const result = await generateBotCode(body);
    res.status(200).json(result);
  } catch (err) {
    console.error("[/api/bots/generate]", err);
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
}
