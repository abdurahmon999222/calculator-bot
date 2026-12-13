"use strict";

const { createInitialState, applyAction, formatDisplay } = require("./calculator");

const CALCULATOR_KEYBOARD = {
  inline_keyboard: [
    [
      { text: "C", callback_data: "calc:C" },
      { text: "⌫", callback_data: "calc:DEL" },
      { text: "%", callback_data: "calc:%" },
      { text: "÷", callback_data: "calc:/" },
    ],
    [
      { text: "7", callback_data: "calc:7" },
      { text: "8", callback_data: "calc:8" },
      { text: "9", callback_data: "calc:9" },
      { text: "×", callback_data: "calc:*" },
    ],
    [
      { text: "4", callback_data: "calc:4" },
      { text: "5", callback_data: "calc:5" },
      { text: "6", callback_data: "calc:6" },
      { text: "−", callback_data: "calc:-" },
    ],
    [
      { text: "1", callback_data: "calc:1" },
      { text: "2", callback_data: "calc:2" },
      { text: "3", callback_data: "calc:3" },
      { text: "+", callback_data: "calc:+" },
    ],
    [
      { text: "±", callback_data: "calc:SIGN" },
      { text: "0", callback_data: "calc:0" },
      { text: ".", callback_data: "calc:." },
      { text: "=", callback_data: "calc:EQ" },
    ],
  ],
};

function renderCalculatorText(state) {
  const lines = ["🧮 *Kalkulator*"];
  if (state.lastCalculation) {
    lines.push(`_${state.lastCalculation}_`);
  }
  if (state.error) {
    lines.push(`\`${state.error}\``);
  } else {
    lines.push(`\`${formatDisplay(state.expression)}\``);
  }
  return lines.join("\n\n");
}

function createCalculatorBot(token) {
  const apiBase = `https://api.telegram.org/bot${token}`;
  const states = new Map();
  let offset = 0;
  let running = false;

  async function callApi(method, payload = {}) {
    const res = await fetch(`${apiBase}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) {
      const error = new Error(data.description || `Telegram API error: ${method}`);
      error.code = data.error_code;
      throw error;
    }
    return data.result;
  }

  function getStateKey(chatId, messageId) {
    return `${chatId}:${messageId}`;
  }

  async function sendCalculator(chatId) {
    const state = createInitialState();
    const sent = await callApi("sendMessage", {
      chat_id: chatId,
      text: renderCalculatorText(state),
      parse_mode: "Markdown",
      reply_markup: CALCULATOR_KEYBOARD,
    });
    states.set(getStateKey(chatId, sent.message_id), state);
  }

  async function handleMessage(message) {
    if (!message || !message.chat || typeof message.text !== "string") return;
    const text = message.text.trim();
    const chatId = message.chat.id;

    if (text.startsWith("/start") || text.startsWith("/calc")) {
      await sendCalculator(chatId);
      return;
    }

    if (text.startsWith("/help")) {
      await callApi("sendMessage", {
        chat_id: chatId,
        text: "Kalkulatorni ochish uchun /calc yoki /start buyrug'ini yuboring.\n\nQo'llab-quvvatlanadigan amallar: `+`, `−`, `×`, `÷`, `%`, `±`",
        parse_mode: "Markdown",
      });
    }
  }

  async function handleCallbackQuery(query) {
    const data = query.data || "";
    if (!data.startsWith("calc:") || !query.message) {
      await callApi("answerCallbackQuery", { callback_query_id: query.id });
      return;
    }

    const action = data.slice(5);
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const key = getStateKey(chatId, messageId);
    const current = states.get(key) || createInitialState();
    const next = applyAction(current, action);
    states.set(key, next);

    const newText = renderCalculatorText(next);
    const oldText = query.message.text || "";

    await callApi("answerCallbackQuery", { callback_query_id: query.id }).catch(() => {});

    if (newText.replace(/[*_`]/g, "") === oldText && !next.error && action !== "C") {
      return;
    }

    try {
      await callApi("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: newText,
        parse_mode: "Markdown",
        reply_markup: CALCULATOR_KEYBOARD,
      });
    } catch (err) {
      if (!String(err.message).includes("message is not modified")) {
        console.error("Xabarni yangilashda xato:", err.message);
      }
    }
  }

  async function start() {
    running = true;
    const me = await callApi("getMe");
    console.log(`✅ Bot ishga tushdi: @${me.username}`);

    await callApi("setMyCommands", {
      commands: [
        { command: "calc", description: "Kalkulatorni ochish" },
        { command: "help", description: "Yordam" },
      ],
    }).catch(() => {});

    while (running) {
      try {
        const updates = await callApi("getUpdates", {
          offset,
          timeout: 30,
          allowed_updates: ["message", "callback_query"],
        });

        for (const update of updates) {
          offset = update.update_id + 1;
          if (update.message) {
            await handleMessage(update.message);
          } else if (update.callback_query) {
            await handleCallbackQuery(update.callback_query);
          }
        }
      } catch (err) {
        console.error("Polling xatosi:", err.message);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  function stop() {
    running = false;
  }

  return { start, stop };
}

module.exports = {
  createCalculatorBot,
  CALCULATOR_KEYBOARD,
  renderCalculatorText,
};
