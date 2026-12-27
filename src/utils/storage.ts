import type { SavedBotRecord } from "../types/bot";

const STORAGE_KEY = "chinexhub_saved_bots_v1";

export function loadSavedBots(): SavedBotRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedBotRecord[]) : [];
  } catch {
    return [];
  }
}

export function persistSavedBots(bots: SavedBotRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bots));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function triggerTextDownload(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeFileName(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || "CHINEXHUB_Bot";
}

export function buildInstallChecklist(botName: string, platform: "mt5" | "mt4" | "both"): string {
  const safeName = sanitizeFileName(botName);
  const lines = [
    `CHINEXHUB — Installation Checklist`,
    `Bot Name: ${safeName}`,
    `Platform: ${platform === "both" ? "MetaTrader 5 (.mq5) & MetaTrader 4 (.mq4)" : platform.toUpperCase()}`,
    ``,
  ];

  if (platform === "mt5" || platform === "both") {
    lines.push(
      `=== MetaTrader 5 (MT5) ===`,
      `1. Open MT5 -> File -> Open Data Folder.`,
      `2. Copy ${safeName}.mq5 into MQL5\\Experts\\.`,
      `3. Press F4 to open MetaEditor, open ${safeName}.mq5, and press F7 (Compile).`,
      `4. Verify 0 errors in the Toolbox Errors tab.`,
      `5. Back in MT5, right-click Expert Advisors -> Refresh.`,
      `6. Drag ${safeName} onto your chart and tick "Allow Algo Trading".`,
      `7. Optional: In the Inputs tab click "Load" and select ${safeName}_MT5.set.`,
      `8. Enable the "Algo Trading" button in the top MT5 toolbar.`,
      ``
    );
  }

  if (platform === "mt4" || platform === "both") {
    lines.push(
      `=== MetaTrader 4 (MT4) ===`,
      `1. Open MT4 -> File -> Open Data Folder.`,
      `2. Copy ${safeName}.mq4 into MQL4\\Experts\\.`,
      `3. Press F4 to open MetaEditor, open ${safeName}.mq4, and press F7 (Compile).`,
      `4. Verify 0 errors in the Toolbox Errors tab.`,
      `5. Back in MT4, right-click Expert Advisors -> Refresh.`,
      `6. Drag ${safeName} onto your chart and tick "Allow live trading".`,
      `7. Optional: In the Inputs tab click "Load" and select ${safeName}_MT4.set.`,
      `8. Enable the "AutoTrading" button in the top MT4 toolbar.`,
      ``
    );
  }

  lines.push(
    `=== Reminder ===`,
    `Always test in MetaTrader Strategy Tester (Ctrl+R) and on a demo account before live deployment.`
  );

  return lines.join("\n");
}
