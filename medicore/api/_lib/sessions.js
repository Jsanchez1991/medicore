const { createClient } = require('@supabase/supabase-js');

const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY
);

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const memoryFallback = new Map();

async function getSession(phone) {
  try {
    const { data, error } = await sb
      .from('bot_sessions')
      .select('history, updated_at')
      .eq('phone', phone)
      .single();

    if (!error && data) {
      const age = Date.now() - new Date(data.updated_at).getTime();
      if (age < SESSION_TTL_MS && Array.isArray(data.history)) {
        return { phone, history: data.history, lastActivity: Date.now() };
      }
    }
  } catch (e) {
    console.warn('⚠️  bot_sessions read fallback:', e.message);
  }

  if (memoryFallback.has(phone)) {
    return memoryFallback.get(phone);
  }
  const fresh = { phone, history: [], lastActivity: Date.now() };
  memoryFallback.set(phone, fresh);
  return fresh;
}

async function saveSession(session) {
  memoryFallback.set(session.phone, session);
  try {
    // Keep last 20 messages to avoid oversized rows
    const trimmed = Array.isArray(session.history) ? session.history.slice(-20) : [];
    await sb
      .from('bot_sessions')
      .upsert(
        { phone: session.phone, history: trimmed, updated_at: new Date().toISOString() },
        { onConflict: 'phone' }
      );
  } catch (e) {
    console.warn('⚠️  bot_sessions save fallback:', e.message);
  }
}

module.exports = { getSession, saveSession };
