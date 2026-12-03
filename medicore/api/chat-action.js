const { sendWhatsApp, sendTyping } = require('./_lib/evolution');
const { setBotActive, saveMessage } = require('./_lib/inbox');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, phone, text, active } = req.body || {};
  if (!phone) {
    return res.status(400).json({ error: 'phone requerido' });
  }

  try {
    if (action === 'toggle_bot') {
      await setBotActive(phone, !!active);
      return res.status(200).json({ ok: true, phone, bot_active: !!active });
    }

    if (action === 'send') {
      if (!text || !text.trim()) {
        return res.status(400).json({ error: 'text requerido' });
      }
      await sendTyping(phone, 1200);
      await sendWhatsApp(phone, text.trim());
      await saveMessage({
        phone,
        direction: 'out',
        sender: 'human',
        type: 'text',
        body: text.trim()
      });
      // Al responder un humano, pausar el bot automáticamente en este chat
      await setBotActive(phone, false);
      return res.status(200).json({ ok: true, bot_active: false });
    }

    return res.status(400).json({ error: 'action inválida' });
  } catch (e) {
    console.error('❌ chat-action error:', e.message);
    return res.status(500).json({ error: e.message });
  }
};
