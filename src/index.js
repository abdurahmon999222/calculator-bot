"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");
const { createCalculatorBot } = require("./bot");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, "..", ".env"));

const token = process.env.BOT_TOKEN;
if (!token || token === "your_telegram_bot_token_here") {
  console.error("❌ BOT_TOKEN topilmadi. .env fayliga BotFather bergan tokenni kiriting.");
  process.exit(1);
}

const bot = createCalculatorBot(token);

let healthServer = null;
if (process.env.PORT) {
  const port = Number(process.env.PORT);
  healthServer = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Kalkulator bot ishlayapti!");
  });
  healthServer.listen(port, "0.0.0.0", () => {
    console.log(`Health server listening on port ${port}`);
  });
}

function shutdown() {
  console.log("\nBot to'xtatilmoqda...");
  bot.stop();
  if (healthServer) healthServer.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

bot.start().catch((err) => {
  console.error("❌ Botni ishga tushirishda xato:", err.message);
  process.exit(1);
});
