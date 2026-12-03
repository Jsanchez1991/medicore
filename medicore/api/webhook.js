const { sendWhatsApp, sendTyping, parseMessage, BOT_PHONE } = require('./_lib/evolution');
const { getSession, saveSession } = require('./_lib/sessions');
const { chat } = require('./_lib/claude');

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
  console.log(`📱 [${from}]: ${text}`);

  try {
    await sendTyping(from);
    const session = await getSession(from);
    const reply = await chat(session, text);
    await saveSession(session);
    await sendWhatsApp(from, reply);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('❌ Error processing:', e.message);
    try {
      await sendWhatsApp(from, '⚠️ Disculpe, tuvimos un problema técnico. Por favor intente de nuevo.');
    } catch (_) {}
    return res.status(200).json({ ok: false, error: e.message });
  }
};
