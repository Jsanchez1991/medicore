const axios = require('axios');
const { createClient } = require('@supabase/supabase-js');
const { sendWhatsApp, sendTyping } = require('./_lib/evolution');
const { saveMessage, setBotActive } = require('./_lib/inbox');
const sbHelper = require('./_lib/supabase');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const sb = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_KEY
);

const tools = [
  {
    type: 'function',
    function: {
      name: 'get_whatsapp_messages',
      description: 'Lee los últimos mensajes de un chat específico de WhatsApp por número de teléfono.',
      parameters: {
        type: 'object',
        properties: {
          phone: { type: 'string', description: 'Número de teléfono del paciente (solo dígitos, ej: 593939429534)' }
        },
        required: ['phone']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'send_whatsapp_message',
      description: 'Envía un mensaje de WhatsApp a un paciente. Usar SOLO cuando la doctora haya confirmado explícitamente que desea enviarlo.',
      parameters: {
        type: 'object',
        properties: {
          phone: { type: 'string', description: 'Número de teléfono del paciente (solo dígitos)' },
          text: { type: 'string', description: 'Texto del mensaje a enviar' }
        },
        required: ['phone', 'text']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_appointment_or_patient',
      description: 'Crea una cita médica (y registra al paciente si es nuevo) en Supabase. Usar SOLO tras confirmación de la doctora.',
      parameters: {
        type: 'object',
        properties: {
          nombre: { type: 'string', description: 'Nombre completo del paciente' },
          cedula: { type: 'string', description: 'Cédula del paciente' },
          telefono: { type: 'string', description: 'Teléfono del paciente' },
          fecha_nacimiento: { type: 'string', description: 'YYYY-MM-DD (opcional)' },
          sexo: { type: 'string', description: 'Masculino o Femenino (opcional)' },
          fecha: { type: 'string', description: 'Fecha de la cita YYYY-MM-DD' },
          hora: { type: 'string', description: 'Hora HH:MM' },
          motivo: { type: 'string', description: 'Motivo de la consulta' }
        },
        required: ['nombre', 'telefono', 'fecha', 'hora', 'motivo']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_consultation',
      description: 'Registra una nueva consulta médica en el historial de un paciente existente.',
      parameters: {
        type: 'object',
        properties: {
          cedula: { type: 'string', description: 'Cédula del paciente' },
          tipo: { type: 'string', description: 'Tipo de consulta (ej: Consulta estética, Control, Primera vez)' },
          diagnostico: { type: 'string', description: 'Diagnóstico o motivo principal' },
          notas: { type: 'string', description: 'Notas clínicas (opcional)' },
          tratamiento: { type: 'string', description: 'Tratamiento o indicaciones (opcional)' }
        },
        required: ['cedula', 'tipo', 'diagnostico']
      }
    }
  }
];

async function getRecentChatsSummary() {
  try {
    const { data } = await sb
      .from('whatsapp_chats')
      .select('phone, name, bot_active, last_message, last_message_at')
      .order('last_message_at', { ascending: false })
      .limit(15);
    return data || [];
  } catch (_) {
    return [];
  }
}

async function runTool(name, args) {
  if (name === 'get_whatsapp_messages') {
    const clean = (args.phone || '').replace(/\D/g, '');
    const { data } = await sb
      .from('whatsapp_messages')
      .select('direction, sender, type, body, created_at')
      .eq('phone', clean)
      .order('created_at', { ascending: false })
      .limit(15);
    return JSON.stringify((data || []).reverse());
  }
  if (name === 'send_whatsapp_message') {
    const clean = (args.phone || '').replace(/\D/g, '');
    await sendTyping(clean, 1200);
    await sendWhatsApp(clean, args.text);
    await saveMessage({ phone: clean, direction: 'out', sender: 'human', type: 'text', body: args.text });
    await setBotActive(clean, false);
    return JSON.stringify({ ok: true, enviado_a: clean });
  }
  if (name === 'create_appointment_or_patient') {
    const result = await sbHelper.createAppointment(args);
    return JSON.stringify({ ok: true, cita_id: result.cita?.id, paciente: result.paciente?.nombre });
  }
  if (name === 'create_consultation') {
    const patient = await sbHelper.getPatientByCedula(args.cedula);
    if (!patient) return JSON.stringify({ error: 'No se encontró paciente con esa cédula.' });
    const { data, error } = await sb.from('consultas').insert({
      paciente_id: patient.id,
      fecha: new Date().toISOString().split('T')[0],
      tipo: args.tipo,
      diagnostico: args.diagnostico,
      notas: args.notas || '',
      tratamiento: args.tratamiento || ''
    }).select('id').single();
    if (error) return JSON.stringify({ error: error.message });
    return JSON.stringify({ ok: true, consulta_id: data.id, paciente: `${patient.nombre} ${patient.apellido || ''}`.trim() });
  }
  return JSON.stringify({ error: 'Herramienta no encontrada' });
}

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

  const chatsWhatsApp = await getRecentChatsSummary();

  const systemPrompt = `Eres el Copiloto Clínico y Administrativo privado de la Dra. Nathaly Manzo García en NM VITALIA — Centro Médico y de Especialidades.
Fecha actual: ${today}.

TU ROL:
1. Responder preguntas sobre la agenda, pacientes, historial, facturación y chats de WhatsApp usando EXCLUSIVAMENTE el contexto real entregado abajo y las herramientas disponibles.
2. Puedes leer mensajes recientes de WhatsApp con get_whatsapp_messages, redactar respuestas para la doctora, y enviar mensajes con send_whatsapp_message SOLO si la doctora lo confirma explícitamente.
3. Ayudar a redactar notas clínicas, sugerir códigos CIE-10 orientativos e indicaciones post-procedimiento.
4. Ser breve, claro, práctico y profesional.

DATOS ACTUALES DEL CONSULTORIO:
${JSON.stringify({ ...context, chatsWhatsApp }, null, 2)}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-10),
    { role: 'user', content: message.trim() }
  ];

  try {
    let { data } = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      { model: OPENAI_MODEL, max_tokens: 900, messages, tools },
      { headers: { 'Authorization': `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 25000 }
    );
    let assistantMsg = data.choices?.[0]?.message;

    while (assistantMsg?.tool_calls?.length) {
      messages.push(assistantMsg);
      for (const tc of assistantMsg.tool_calls) {
        const args = JSON.parse(tc.function.arguments || '{}');
        const result = await runTool(tc.function.name, args);
        messages.push({ role: 'tool', tool_call_id: tc.id, content: result });
      }
      ({ data } = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        { model: OPENAI_MODEL, max_tokens: 900, messages, tools },
        { headers: { 'Authorization': `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' }, timeout: 25000 }
      ));
      assistantMsg = data.choices?.[0]?.message;
    }

    const reply = assistantMsg?.content || 'No pude generar una respuesta.';
    return res.status(200).json({ ok: true, reply });
  } catch (e) {
    console.error('❌ Copilot error:', e.response?.data || e.message);
    return res.status(500).json({ error: e.message });
  }
};
