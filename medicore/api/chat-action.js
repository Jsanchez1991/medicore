const { sendWhatsApp, sendMedia, sendAudio, getConnectionState, getQrCode, sendTyping } = require('./_lib/evolution');
const { setBotActive, saveMessage } = require('./_lib/inbox');

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const action = req.query?.action;
      if (action === 'status') {
        const state = await getConnectionState();
        return res.status(200).json({ ok: true, state });
      }
      if (action === 'connect_qr') {
        const state = await getConnectionState();
        if (state === 'open') return res.status(200).json({ ok: true, state: 'open' });
        const qr = await getQrCode();
        return res.status(200).json({ ok: true, state, ...qr });
      }
      return res.status(400).json({ error: 'action inválida' });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, phone, text, active, mediatype, media, fileName, caption } = req.body || {};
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
      await setBotActive(phone, false);
      return res.status(200).json({ ok: true, bot_active: false });
    }

    if (action === 'send_media') {
      if (!media) return res.status(400).json({ error: 'media requerido' });
      const rawBase64 = media.includes('base64,') ? media.split('base64,')[1] : media;
      await sendMedia(phone, {
        mediatype: mediatype || 'document',
        media: rawBase64,
        caption: caption || '',
        fileName: fileName || 'archivo'
      });
      await saveMessage({
        phone,
        direction: 'out',
        sender: 'human',
        type: mediatype === 'image' ? 'image' : 'document',
        body: caption || fileName || 'Archivo',
        mediaUrl: media
      });
      await setBotActive(phone, false);
      return res.status(200).json({ ok: true, bot_active: false });
    }

    if (action === 'send_audio') {
      if (!media) return res.status(400).json({ error: 'audio requerido' });
      const rawBase64 = media.includes('base64,') ? media.split('base64,')[1] : media;
      await sendAudio(phone, rawBase64);
      await saveMessage({
        phone,
        direction: 'out',
        sender: 'human',
        type: 'audio',
        body: 'Nota de voz',
        mediaUrl: media
      });
      await setBotActive(phone, false);
      return res.status(200).json({ ok: true, bot_active: false });
    }

    return res.status(400).json({ error: 'action inválida' });
  } catch (e) {
    console.error('❌ chat-action error:', e.message);
    return res.status(500).json({ error: e.message });
  }
};
