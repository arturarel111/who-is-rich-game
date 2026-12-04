import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { getDemoState, buyBusiness, upgradeBusiness } from "./simulation.js";

const app = express();
const port = Number(process.env.PORT || 3000);
app.use(cors());
app.use(express.json({ limit: "32kb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "who-is-rich-api", mode: process.env.NODE_ENV || "development" }));
app.get("/api/game/state", (_req, res) => res.json(getDemoState()));

const actionSchema = z.object({ businessId: z.string().min(1) });
app.post("/api/game/business/buy", (req, res) => {
  const parsed = actionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request" });
  const result = buyBusiness(parsed.data.businessId);
  return result.ok ? res.json(result.state) : res.status(400).json({ error: result.error });
});
app.post("/api/game/business/upgrade", (req, res) => {
  const parsed = actionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid request" });
  const result = upgradeBusiness(parsed.data.businessId);
  return result.ok ? res.json(result.state) : res.status(400).json({ error: result.error });
});

if (process.env.NODE_ENV === "production") {
  const here = path.dirname(fileURLToPath(import.meta.url));
  app.use(express.static(path.resolve(here, "../client")));
  app.get("*", (_req, res) => res.sendFile(path.resolve(here, "../client/index.html")));
}

app.listen(port, () => console.log(`WHO IS RICH API listening on :${port}`));