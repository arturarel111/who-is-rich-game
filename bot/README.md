# Telegram bot scaffold

Create a bot with @BotFather, then set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, and `APP_URL` in the deployment environment.

Never commit the bot token. The next integration step will add secure webhook or long-polling handlers for /start and the Mini App launch button. The Mini App backend must validate Telegram initData before using Telegram user identity.