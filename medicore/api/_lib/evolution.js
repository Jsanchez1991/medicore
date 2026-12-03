const axios = require('axios');

const EVOLUTION_URL      = (process.env.EVOLUTION_API_URL || '').replace(/\/+$/, '');
const EVOLUTION_API_KEY  = process.env.EVOLUTION_API_KEY;
const EVOLUTION_INSTANCE = process.env.EVOLUTION_INSTANCE;
const BOT_PHONE          = (process.env.BOT_PHONE || '').replace(/\D/g, '');

// ── Send WhatsApp message (Evolution API v2) ──
async function sendWhatsApp(to, text) {
  const phone = to.replace(/\D/g, '');
  try {
    await axios.post(
      `${EVOLUTION_URL}/message/sendText/${EVOLUTION_INSTANCE}`,
      { number: phone, text },
      {
        headers: { 'apikey': EVOLUTION_API_KEY, 'Content-Type': 'application/json' },
        timeout: 15000
      }
    );
    console.log(`✅ Sent to ${phone}: ${text.slice(0, 60)}...`);
  } catch (e) {
    console.error(`❌ Send error:`, e.response?.data || e.message);
    throw e;
  }
}

// ── Typing indicator (Evolution API v2) ──
async function sendTyping(to, delayMs = 2000) {
  try {
    await axios.post(
      `${EVOLUTION_URL}/chat/sendPresence/${EVOLUTION_INSTANCE}`,
      { number: to.replace(/\D/g, ''), delay: delayMs, presence: 'composing' },
      {
        headers: { 'apikey': EVOLUTION_API_KEY, 'Content-Type': 'application/json' },
        timeout: 5000
      }
    );
  } catch (_) {}
}

function humanDelay(text = '') {
  // Simula tiempo de escritura natural (entre 1.5s y 4s según longitud)
  const ms = Math.min(4000, Math.max(1500, text.length * 18));
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ── Extract phone + text from Evolution API v2 webhook payload ──
function parseMessage(body) {
  if (!body) return null;
  const event = (body.event || '').toLowerCase();

  if (!event.includes('upsert')) return null;

  const data = body.data;
  if (!data) return null;

  const msg = Array.isArray(data) ? data[0] : data;
  if (!msg) return null;

  const key = msg.key || {};

  // Ignore own messages
  if (key.fromMe === true) return null;

  const remoteJid = key.remoteJid || '';

  // Ignore group chats and status broadcasts
  if (remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') return null;

  // Extract clean phone number (handles @s.whatsapp.net and @lid fallback)
  const rawJid = remoteJid.endsWith('@lid')
    ? (key.remoteJidAlt || key.senderPn || remoteJid)
    : remoteJid;

  const from = rawJid.replace(/@.*$/, '').replace(/\D/g, '');

  if (!from || from === BOT_PHONE) return null;

  const text =
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    null;

  if (!text || typeof text !== 'string' || text.trim() === '') return null;

  return { from, text };
}

module.exports = { sendWhatsApp, sendTyping, humanDelay, parseMessage, BOT_PHONE };
