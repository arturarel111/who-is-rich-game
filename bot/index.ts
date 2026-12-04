import "dotenv/config";

async function call(api: string, method: string, body: Record<string, unknown> = {}) {
  const response = await fetch(`${api}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await response.json() as { ok: boolean; result?: any; description?: string };
  if (!data.ok) throw new Error(data.description || `Ошибка Telegram API: ${method}`);
  return data.result;
}

export async function startBot() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const username = process.env.TELEGRAM_BOT_USERNAME;
  const appUrl = process.env.APP_URL;
  if (!token) {
    console.warn("Telegram-бот не запущен: TELEGRAM_BOT_TOKEN не задан");
    return;
  }
  if (!appUrl) {
    console.warn("Telegram-бот не запущен: APP_URL не задан");
    return;
  }

  const api = `https://api.telegram.org/bot${token}`;
  let offset = 0;

  try {
    await call(api, "deleteWebhook", { drop_pending_updates: false });
    await call(api, "setChatMenuButton", {
      menu_button: {
        type: "web_app",
        text: "Открыть приложение",
        web_app: { url: appUrl }
      }
    });
    await call(api, "setMyCommands", {
      commands: [
        { command: "start", description: "Открыть WHO IS RICH" },
        { command: "help", description: "Помощь по игре" }
      ]
    });
    console.log(`WHO IS RICH бот запущен${username ? ` (@${username})` : ""}; кнопка меню настроена`);
  } catch (error) {
    console.error("Не удалось настроить меню Telegram-бота:", error);
  }

  async function reply(chatId: number, message: string) {
    const keyboard = {
      inline_keyboard: [[{
        text: "👑 ОТКРЫТЬ WHO IS RICH",
        web_app: { url: appUrl }
      }]]
    };
    await call(api, "sendMessage", {
      chat_id: chatId,
      text: message,
      reply_markup: keyboard
    });
  }

  while (true) {
    try {
      const updates = await call(api, "getUpdates", {
        offset,
        timeout: 25,
        allowed_updates: ["message"]
      }) as any[];
      for (const update of updates) {
        offset = update.update_id + 1;
        const message = update.message;
        if (!message?.chat?.id || typeof message.text !== "string") continue;
        if (message.text.startsWith("/start")) {
          await reply(
            message.chat.id,
            "👑 Добро пожаловать в WHO IS RICH!\n\nСоздай собственную бизнес-империю, приобретай компании, увеличивай доход и поднимайся в рейтинге богатейших игроков.\n\nТвой путь к вершине начинается здесь. Нажми кнопку ниже, чтобы войти в игру.\n\n💰 Вся игровая валюта виртуальная и не имеет реальной денежной стоимости."
          );
        } else if (message.text.startsWith("/help")) {
          await reply(
            message.chat.id,
            "Как играть в WHO IS RICH:\n\n1. Открой приложение кнопкой ниже.\n2. Покупай и развивай бизнес.\n3. Увеличивай состояние и поднимайся в рейтинге.\n\nИгровая валюта виртуальная и не выводится в реальные деньги."
          );
        }
      }
    } catch (error) {
      console.error("Ошибка получения сообщений Telegram:", error);
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}