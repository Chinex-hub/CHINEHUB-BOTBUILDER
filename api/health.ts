import type { ServerlessReq, ServerlessRes } from "./_lib/botService.js";

export default function handler(_req: ServerlessReq, res: ServerlessRes) {
  res.status(200).json({ ok: true });
}
