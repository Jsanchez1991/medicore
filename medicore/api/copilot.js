const axios = require('axios');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!OPENAI_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar OPENAI_API_KEY' });
  }

  const { message, history = [], context = {} } = req.body || {};
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'message requerido' });
  }

  const today = new Date().toLocaleDateString('es-EC', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  const systemPrompt = `Eres el Copiloto Clínico y Administrativo privado de la Dra. Nathaly Manzo García en NM VITALIA — Centro Médico y de Especialidades.
Fecha actual: ${today}.

TU ROL:
1. Responder preguntas sobre la agenda, pacientes, historial y facturación usando EXCLUSIVAMENTE el contexto real entregado abajo (nunca inventes datos).
2. Ayudar a redactar notas clínicas estructuradas, sugerir códigos CIE-10 orientativos y redactar indicaciones post-procedimiento (ej. Botox, rinomodelación, armonización facial, sueroterapia, estética íntima).
3. Ser breve, claro, práctico y profesional. Usa listas cortas cuando ayude.

DATOS ACTUALES DEL CONSULTORIO:
${JSON.stringify(context, null, 2)}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-10),
    { role: 'user', content: message.trim() }
  ];

  try {
    const { data } = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      { model: OPENAI_MODEL, max_tokens: 900, messages },
      { headers: { 'Authorization': `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 25000 }
    );
    const reply = data.choices?.[0]?.message?.content || 'No pude generar una respuesta.';
    return res.status(200).json({ ok: true, reply });
  } catch (e) {
    console.error('❌ Copilot error:', e.response?.data || e.message);
    return res.status(500).json({ error: e.message });
  }
};
