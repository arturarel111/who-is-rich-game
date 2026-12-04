import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { initializeDatabase, upsertTelegramPlayer, getPlayerState, purchaseOrUpgrade } from "./db.js";
import { verifyTelegramInitData } from "./telegram-auth.js";

const app = express();
const port = Number(process.env.PORT || 3000);
app.use(cors());
app.use(express.json({ limit: "32kb" }));

async function authenticatedPlayer(req: express.Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const user = verifyTelegramInitData(req.header("x-telegram-init-data") || "", token);
  if (!user) throw new Error("Open the game from its Telegram bot to sign in");
  return upsertTelegramPlayer(user);
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "who-is-rich-api", database: "postgres", mode: process.env.NODE_ENV || "development" }));

app.get("/api/game/state", async (req, res) => {
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await getPlayerState(playerId));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unable to load game";
    return res.status(message.includes("not configured") ? 503 : 401).json({ error: message });
  }
});

const actionSchema = z.object({ businessId: z.string().min(1) });
for (const action of ["buy", "upgrade"] as const) {
  app.post(`/api/game/business/${action}`, async (req, res) => {
    const parsed = actionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid request" });
    try {
      const playerId = await authenticatedPlayer(req);
      return res.json(await purchaseOrUpgrade(playerId, parsed.data.businessId, action));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Action failed";
      const status = message.includes("not configured") ? 503 : message.startsWith("You ") || message.startsWith("Not enough") ? 400 : 401;
      return res.status(status).json({ error: message });
    }
  });
}

if (process.env.NODE_ENV === "production") {
  const here = path.dirname(fileURLToPath(import.meta.url));
  app.use(express.static(path.resolve(here, "../client")));
  app.get("*", (_req, res) => res.sendFile(path.resolve(here, "../client/index.html")));
}

initializeDatabase().then(() => {
  app.listen(port, () => console.log(`WHO IS RICH API with PostgreSQL listening on :${port}`));
}).catch((error) => {
  console.error("Database initialization failed", error);
  process.exit(1);
});
