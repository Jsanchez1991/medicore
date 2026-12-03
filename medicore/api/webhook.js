const { sendWhatsApp, sendTyping, humanDelay, parseMessage, BOT_PHONE } = require('./_lib/evolution');
const { getSession, saveSession } = require('./_lib/sessions');
const { chat } = require('./_lib/claude');
const { isBotActive, saveMessage } = require('./_lib/inbox');

module.exports = async function handler(req, res) {
  // Health check via GET
  if (req.method === 'GET') {
    return res.status(200).json({
      status: '✅ online',
      bot: process.env.CLINIC_NAME || 'MediCore',
      phone: BOT_PHONE,
      time: new Date().toLocaleString('es-EC')
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const parsed = parseMessage(req.body);
  if (!parsed) {
    return res.status(200).json({ ok: true, skipped: true });
  }

  const { from, text } = parsed;
  const pushName = req.body?.data?.pushName || null;
  console.log(`📱 [${from}]: ${text}`);

  // Guardar mensaje entrante en el Inbox
  await saveMessage({
    phone: from,
    direction: 'in',
    sender: 'patient',
    type: 'text',
    body: text,
    name: pushName
  });

  // Verificar si el bot está activo para este número
  const active = await isBotActive(from);
  if (!active) {
    console.log(`⏸️  Bot pausado para ${from} (Modo Humano)`);
    return res.status(200).json({ ok: true, paused: true });
  }

  try {
    await sendTyping(from, 3000);
    const session = await getSession(from);
    const reply = await chat(session, text);
    await saveSession(session);

    // Simulación natural de escritura antes de enviar
    await sendTyping(from, 2500);
    await humanDelay(reply);

    await sendWhatsApp(from, reply);
    await saveMessage({
      phone: from,
      direction: 'out',
      sender: 'bot',
      type: 'text',
      body: reply
    });

    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('❌ Error processing:', e.message);
    try {
      await sendWhatsApp(from, '⚠️ Disculpe, tuvimos un problema técnico. Por favor intente de nuevo.');
    } catch (_) {}
    return res.status(200).json({ ok: false, error: e.message });
  }
};
