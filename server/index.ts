import "dotenv/config";
import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { initializeDatabase, upsertTelegramPlayer, getPlayerState, purchaseOrUpgrade, getPandaState, tapPanda, upgradePanda, createPremiumOrder, getPremiumStatus } from "./db.js";
import { verifyTelegramInitData } from "./telegram-auth.js";
import { startBot } from "../bot/index.js";

const app = express();
const port = Number(process.env.PORT || 3000);
app.use(cors());
app.use(express.json({ limit: "32kb" }));

async function authenticatedPlayer(req: express.Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("Токен Telegram-бота не настроен");
  const user = verifyTelegramInitData(req.header("x-telegram-init-data") || "", token);
  if (!user) throw new Error("Открой игру через Telegram-бота, чтобы войти");
  return upsertTelegramPlayer(user);
}


app.post("/api/premium/invoice", async (req, res) => {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return res.status(503).json({ error: "Оплата временно недоступна" });
    const user = verifyTelegramInitData(req.header("x-telegram-init-data") || "", token);
    if (!user) return res.status(401).json({ error: "Открой игру через Telegram" });
    const playerId = await upsertTelegramPlayer(user);
    const payload = randomUUID();
    await createPremiumOrder(playerId, user.id, payload);
    const response = await fetch(`https://api.telegram.org/bot${token}/createInvoiceLink`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "WHO IS RICH VIP",
        description: "Премиум-статус на 30 дней: особый статус и игровые преимущества.",
        payload,
        provider_token: "",
        currency: "XTR",
        prices: [{ label: "VIP на 30 дней", amount: 300 }]
      })
    });
    const result = await response.json() as { ok: boolean; result?: string; description?: string };
    if (!result.ok || !result.result) throw new Error(result.description || "Не удалось создать счёт");
    return res.json({ invoiceUrl: result.result, stars: 300, days: 30 });
  } catch (e) {
    console.error("Ошибка создания VIP-счёта:", e);
    return res.status(500).json({ error: "Не удалось создать счёт. Попробуй позже." });
  }
});

app.get("/api/premium/status", async (req, res) => {
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await getPremiumStatus(playerId));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось проверить VIP";
    return res.status(401).json({ error: message });
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "who-is-rich-api", database: "postgres", mode: process.env.NODE_ENV || "development" }));

app.get("/api/game/state", async (req, res) => {
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await getPlayerState(playerId));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось загрузить игру";
    return res.status(message.includes("не настроен") ? 503 : 401).json({ error: message });
  }
});

app.get("/api/panda/state", async (req, res) => {
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await getPandaState(playerId));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось загрузить панду";
    return res.status(message.includes("не настроен") ? 503 : 401).json({ error: message });
  }
});

app.post("/api/panda/tap", async (req, res) => {
  const parsed = z.object({ taps: z.number().int().min(1).max(20) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Некорректное количество нажатий" });
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await tapPanda(playerId, parsed.data.taps));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось начислить монеты";
    return res.status(message.includes("не настроен") ? 503 : 401).json({ error: message });
  }
});

app.post("/api/panda/upgrade", async (req, res) => {
  const parsed = z.object({ kind: z.enum(["power", "energy", "passive"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Неизвестное улучшение" });
  try {
    const playerId = await authenticatedPlayer(req);
    return res.json(await upgradePanda(playerId, parsed.data.kind));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось улучшить панду";
    return res.status(message.includes("Недостаточно") ? 400 : message.includes("не настроен") ? 503 : 401).json({ error: message });
  }
});

const actionSchema = z.object({ businessId: z.string().min(1) });
for (const action of ["buy", "upgrade"] as const) {
  app.post(`/api/game/business/${action}`, async (req, res) => {
    const parsed = actionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Некорректный запрос" });
    try {
      const playerId = await authenticatedPlayer(req);
      return res.json(await purchaseOrUpgrade(playerId, parsed.data.businessId, action));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Не удалось выполнить действие";
      const businessError = ["Этот бизнес уже принадлежит тебе", "Сначала приобрети этот бизнес", "Недостаточно игровых средств", "Игрок или бизнес не найден"].includes(message);
      const status = message.includes("не настроен") ? 503 : businessError ? 400 : 401;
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
  app.listen(port, () => {
    console.log(`WHO IS RICH API with PostgreSQL listening on :${port}`);
    void startBot().catch(error => console.error("Не удалось запустить Telegram-бота:", error));
  });
}).catch((error) => {
  console.error("Ошибка инициализации базы данных", error);
  process.exit(1);
});