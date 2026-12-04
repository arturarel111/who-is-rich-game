import "dotenv/config";

const token = process.env.TELEGRAM_BOT_TOKEN;
const username = process.env.TELEGRAM_BOT_USERNAME;
const appUrl = process.env.APP_URL;
if (!token) throw new Error("TELEGRAM_BOT_TOKEN is required");
if (!appUrl) console.warn("APP_URL is missing; the Mini App button will not be available yet");

const api = `https://api.telegram.org/bot${token}`;
let offset = 0;
async function call(method: string, body: Record<string, unknown> = {}) {
  const response = await fetch(`${api}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json() as { ok: boolean; result?: any; description?: string };
  if (!data.ok) throw new Error(data.description || `Telegram API error: ${method}`);
  return data.result;
}
async function reply(chatId: number, text: string) {
  const keyboard = appUrl ? { inline_keyboard: [[{ text: "👑 OPEN WHO IS RICH", web_app: { url: appUrl } }]] } : undefined;
  await call("sendMessage", { chat_id: chatId, text, ...(keyboard ? { reply_markup: keyboard } : {}) });
}
async function main() {
  console.log(`WHO IS RICH bot started${username ? ` (@${username})` : ""}`);
  while (true) {
    try {
      const updates = await call("getUpdates", { offset, timeout: 25, allowed_updates: ["message"] }) as any[];
      for (const update of updates) {
        offset = update.update_id + 1;
        const message = update.message;
        if (!message?.chat?.id || typeof message.text !== "string") continue;
        if (message.text.startsWith("/start")) {
          await reply(message.chat.id, "Welcome to WHO IS RICH. Build your empire, acquire businesses and climb the wealth rankings. Your journey starts here.");
        } else if (message.text.startsWith("/help")) {
          await reply(message.chat.id, "Use /start to open WHO IS RICH. This is a virtual economic simulation; game currency has no real-world cash value.");
        }
      }
    } catch (error) {
      console.error("Bot polling error:", error);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}
void main();