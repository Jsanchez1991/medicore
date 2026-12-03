const { createClient } = require('@supabase/supabase-js');

const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY
);

async function isBotActive(phone) {
  try {
    const { data, error } = await sb
      .from('whatsapp_chats')
      .select('bot_active')
      .eq('phone', phone)
      .single();
    if (error || !data) return true; // Por defecto activo para chats nuevos
    return data.bot_active !== false;
  } catch (_) {
    return true;
  }
}

async function setBotActive(phone, active) {
  const { error } = await sb
    .from('whatsapp_chats')
    .upsert(
      { phone, bot_active: !!active, last_message_at: new Date().toISOString() },
      { onConflict: 'phone' }
    );
  if (error) throw new Error(error.message);
}

async function saveMessage({ phone, direction, sender, type = 'text', body = '', mediaUrl = null, name = null }) {
  try {
    await sb.from('whatsapp_messages').insert({
      phone,
      direction,
      sender,
      type,
      body,
      media_url: mediaUrl
    });

    const chatUpdate = {
      phone,
      last_message: body ? body.slice(0, 120) : `[${type}]`,
      last_message_at: new Date().toISOString()
    };
    if (name) chatUpdate.name = name;

    await sb
      .from('whatsapp_chats')
      .upsert(chatUpdate, { onConflict: 'phone' });
  } catch (e) {
    console.warn('⚠️  inbox saveMessage:', e.message);
  }
}

module.exports = { isBotActive, setBotActive, saveMessage };
