import pg from "pg";
import { randomUUID } from "node:crypto";

const { Pool } = pg;
export const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined, max: 5 });

const catalog = [
  ["coffee","Maison Coffee","Премиальная городская кофейня.",125000,8500,1200],
  ["agency","Blackline Agency","Бутиковое креативное агентство.",350000,22000,4000],
  ["hotel","Aurelia Hotel","Пятизвёздочный отель премиум-класса.",900000,62000,15000]
] as const;

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS players (
      id UUID PRIMARY KEY, telegram_id BIGINT UNIQUE NOT NULL, username TEXT,
      display_name TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 1,
      cash BIGINT NOT NULL DEFAULT 1000000, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS business_definitions (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
      base_price BIGINT NOT NULL, base_income_hour BIGINT NOT NULL, base_upkeep_hour BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS player_businesses (
      player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      business_id TEXT NOT NULL REFERENCES business_definitions(id),
      level INTEGER NOT NULL DEFAULT 1, purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(player_id, business_id)
    );
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id UUID PRIMARY KEY, player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      amount BIGINT NOT NULL, currency TEXT NOT NULL DEFAULT 'WRC', type TEXT NOT NULL,
      reference TEXT, idempotency_key TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS ledger_player_created_idx ON ledger_entries(player_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS premium_orders (
      payload TEXT PRIMARY KEY,
      player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      telegram_id BIGINT NOT NULL,
      amount INTEGER NOT NULL DEFAULT 300,
      currency TEXT NOT NULL DEFAULT 'XTR',
      status TEXT NOT NULL DEFAULT 'pending',
      telegram_charge_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS premium_subscriptions (
      player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS panda_progress (
      player_id UUID PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
      coins BIGINT NOT NULL DEFAULT 0,
      energy INTEGER NOT NULL DEFAULT 1000,
      max_energy INTEGER NOT NULL DEFAULT 1000,
      tap_power INTEGER NOT NULL DEFAULT 1,
      passive_per_hour BIGINT NOT NULL DEFAULT 0,
      last_energy_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_income_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      total_taps BIGINT NOT NULL DEFAULT 0
    );
  `);
  for (const b of catalog) {
    await pool.query(
      "INSERT INTO business_definitions(id,name,description,base_price,base_income_hour,base_upkeep_hour) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET description=EXCLUDED.description",
      b
    );
  }
}

export async function upsertTelegramPlayer(user: { id: number; username?: string; first_name?: string; last_name?: string }) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username || "МАГНАТ";
  const result = await pool.query(
    `INSERT INTO players(id,telegram_id,username,display_name) VALUES($1,$2,$3,$4)
     ON CONFLICT(telegram_id) DO UPDATE SET username=EXCLUDED.username, display_name=EXCLUDED.display_name
     RETURNING id`,
    [randomUUID(), String(user.id), user.username ?? null, name]
  );
  return result.rows[0].id as string;
}

async function ensurePanda(playerId: string) {
  await pool.query("INSERT INTO panda_progress(player_id) VALUES($1) ON CONFLICT(player_id) DO NOTHING", [playerId]);
}

function pandaState(row: any) {
  return {
    coins: Number(row.coins),
    energy: Number(row.energy),
    maxEnergy: Number(row.max_energy),
    tapPower: Number(row.tap_power),
    passivePerHour: Number(row.passive_per_hour),
    totalTaps: Number(row.total_taps)
  };
}

export async function getPandaState(playerId: string) {
  await ensurePanda(playerId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM panda_progress WHERE player_id=$1 FOR UPDATE", [playerId]);
    const p = result.rows[0];
    const now = Date.now();
    const energyElapsed = Math.max(0, now - new Date(p.last_energy_at).getTime());
    const energy = Math.min(Number(p.max_energy), Number(p.energy) + Math.floor(energyElapsed / 3000));
    const incomeElapsed = Math.max(0, now - new Date(p.last_income_at).getTime());
    const earned = Math.floor(Number(p.passive_per_hour) * incomeElapsed / 3600000);
    await client.query(
      "UPDATE panda_progress SET energy=$1, coins=coins+$2, last_energy_at=$3, last_income_at=$3 WHERE player_id=$4",
      [energy, earned, new Date(now), playerId]
    );
    const updated = await client.query("SELECT * FROM panda_progress WHERE player_id=$1", [playerId]);
    const vip = await client.query("SELECT expires_at FROM premium_subscriptions WHERE player_id=$1 AND expires_at>NOW()", [playerId]);
    await client.query("COMMIT");
    return { ...pandaState(updated.rows[0]), isVip: Boolean(vip.rowCount), vipMultiplier: vip.rowCount ? 2 : 1, vipExpiresAt: vip.rows[0]?.expires_at ?? null };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}

export async function tapPanda(playerId: string, taps: number) {
  await ensurePanda(playerId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM panda_progress WHERE player_id=$1 FOR UPDATE", [playerId]);
    const p = result.rows[0];
    const now = Date.now();
    const elapsed = Math.max(0, now - new Date(p.last_energy_at).getTime());
    const energy = Math.min(Number(p.max_energy), Number(p.energy) + Math.floor(elapsed / 3000));
    const accepted = Math.min(Math.max(0, Math.floor(taps)), 20, energy);
    const vip = await client.query("SELECT 1 FROM premium_subscriptions WHERE player_id=$1 AND expires_at>NOW()", [playerId]);
    const multiplier = vip.rowCount ? 2 : 1;
    const earned = accepted * Number(p.tap_power) * multiplier;
    const remaining = energy - accepted;
    await client.query(
      "UPDATE panda_progress SET coins=coins+$1, energy=$2, total_taps=total_taps+$3, last_energy_at=$4 WHERE player_id=$5",
      [earned, remaining, accepted, new Date(now), playerId]
    );
    const updated = await client.query("SELECT * FROM panda_progress WHERE player_id=$1", [playerId]);
    await client.query("COMMIT");
    return { ...pandaState(updated.rows[0]), accepted, earned };
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}

export async function upgradePanda(playerId: string, kind: "power" | "energy" | "passive") {
  await ensurePanda(playerId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT * FROM panda_progress WHERE player_id=$1 FOR UPDATE", [playerId]);
    const p = result.rows[0];
    let cost = 0;
    if (kind === "power") cost = 100 * Math.pow(2, Number(p.tap_power) - 1);
    if (kind === "energy") cost = 250 * Math.pow(2, Number(p.max_energy) / 1000 - 1);
    if (kind === "passive") cost = 500 * Math.pow(2, Number(p.passive_per_hour) / 100 - 1);
    if (Number(p.coins) < cost) throw new Error("Недостаточно монет");
    if (kind === "power") await client.query("UPDATE panda_progress SET coins=coins-$1, tap_power=tap_power+1 WHERE player_id=$2", [cost, playerId]);
    if (kind === "energy") await client.query("UPDATE panda_progress SET coins=coins-$1, max_energy=max_energy+250, energy=energy+250 WHERE player_id=$2", [cost, playerId]);
    if (kind === "passive") await client.query("UPDATE panda_progress SET coins=coins-$1, passive_per_hour=passive_per_hour+100 WHERE player_id=$2", [cost, playerId]);
    const updated = await client.query("SELECT * FROM panda_progress WHERE player_id=$1", [playerId]);
    await client.query("COMMIT");
    return pandaState(updated.rows[0]);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}

export async function getPlayerState(playerId: string) {
  const [playerResult, businessResult] = await Promise.all([
    pool.query("SELECT display_name,level,cash FROM players WHERE id=$1", [playerId]),
    pool.query(`SELECT d.id,d.name,d.description,d.base_price,d.base_income_hour,d.base_upkeep_hour,
      COALESCE(pb.level,0) AS level FROM business_definitions d LEFT JOIN player_businesses pb
      ON pb.business_id=d.id AND pb.player_id=$1 ORDER BY d.base_price`, [playerId])
  ]);
  if (!playerResult.rowCount) throw new Error("Игрок не найден");
  const p = playerResult.rows[0];
  const businesses = businessResult.rows.map((b: any) => {
    const level = Number(b.level);
    const multiplier = level > 0 ? Math.pow(1.65, level - 1) : 1;
    const upkeepMultiplier = level > 0 ? Math.pow(1.25, level - 1) : 1;
    return { id: b.id, name: b.name, description: b.description, level, owned: level > 0,
      price: Number(b.base_price), incomePerHour: Math.round(Number(b.base_income_hour) * multiplier),
      upkeepPerHour: Math.round(Number(b.base_upkeep_hour) * upkeepMultiplier) };
  });
  const cash = Number(p.cash);
  const assets = businesses.filter((b: any) => b.owned).reduce((n: number,b: any) => n+b.price,0);
  return { player: { name: p.display_name, level: p.level, cash, netWorth: cash + assets }, businesses, lastUpdated: new Date().toISOString() };
}

export async function purchaseOrUpgrade(playerId: string, businessId: string, action: "buy" | "upgrade") {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const [pRes,bRes,ownedRes] = await Promise.all([
      client.query("SELECT cash FROM players WHERE id=$1 FOR UPDATE",[playerId]),
      client.query("SELECT * FROM business_definitions WHERE id=$1",[businessId]),
      client.query("SELECT level FROM player_businesses WHERE player_id=$1 AND business_id=$2 FOR UPDATE",[playerId,businessId])
    ]);
    if (!pRes.rowCount || !bRes.rowCount) throw new Error("Игрок или бизнес не найден");
    const cash = Number(pRes.rows[0].cash), b = bRes.rows[0], owned = ownedRes.rows[0];
    let cost: number;
    if (action === "buy") {
      if (owned) throw new Error("Этот бизнес уже принадлежит тебе");
      cost = Number(b.base_price);
    } else {
      if (!owned) throw new Error("Сначала приобрети этот бизнес");
      cost = Math.round(Number(b.base_price) * (0.55 + Number(owned.level) * 0.35));
    }
    if (cash < cost) throw new Error("Недостаточно игровых средств");
    await client.query("UPDATE players SET cash=cash-$1 WHERE id=$2",[cost,playerId]);
    if (action === "buy") await client.query("INSERT INTO player_businesses(player_id,business_id,level) VALUES($1,$2,1)",[playerId,businessId]);
    else await client.query("UPDATE player_businesses SET level=level+1 WHERE player_id=$1 AND business_id=$2",[playerId,businessId]);
    await client.query("INSERT INTO ledger_entries(id,player_id,amount,type,reference,idempotency_key) VALUES($1,$2,$3,$4,$5,$6)",
      [randomUUID(),playerId,-cost,action,businessId,randomUUID()]);
    await client.query("COMMIT");
    return await getPlayerState(playerId);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}
export async function createPremiumOrder(playerId: string, telegramId: number, payload: string) {
  await pool.query(
    "INSERT INTO premium_orders(payload,player_id,telegram_id,amount,currency,status) VALUES($1,$2,$3,300,'XTR','pending')",
    [payload, playerId, String(telegramId)]
  );
}

export async function checkPremiumOrder(payload: string, telegramId: number, amount: number, currency: string) {
  const result = await pool.query(
    "SELECT 1 FROM premium_orders WHERE payload=$1 AND telegram_id=$2 AND amount=$3 AND currency=$4 AND status='pending'",
    [payload, String(telegramId), amount, currency]
  );
  return Boolean(result.rowCount);
}

export async function activatePremiumOrder(payload: string, telegramId: number, chargeId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const order = await client.query(
      "SELECT * FROM premium_orders WHERE payload=$1 AND telegram_id=$2 FOR UPDATE",
      [payload, String(telegramId)]
    );
    if (!order.rowCount) throw new Error("Платёж не найден");
    const o = order.rows[0];
    if (o.status === "paid") { await client.query("COMMIT"); return; }
    if (Number(o.amount) !== 300 || o.currency !== "XTR") throw new Error("Неверная сумма платежа");
    await client.query(
      "INSERT INTO premium_subscriptions(player_id,expires_at) VALUES($1,NOW()+INTERVAL '30 days') ON CONFLICT(player_id) DO UPDATE SET expires_at=GREATEST(premium_subscriptions.expires_at,NOW())+INTERVAL '30 days',updated_at=NOW()",
      [o.player_id]
    );
    await client.query(
      "UPDATE premium_orders SET status='paid',telegram_charge_id=$1,paid_at=NOW() WHERE payload=$2",
      [chargeId, payload]
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}

export async function getPremiumStatus(playerId: string) {
  const result = await pool.query("SELECT expires_at FROM premium_subscriptions WHERE player_id=$1 AND expires_at>NOW()", [playerId]);
  return { active: Boolean(result.rowCount), expiresAt: result.rows[0]?.expires_at ?? null };
}
