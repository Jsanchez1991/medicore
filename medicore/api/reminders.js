const { sendWhatsApp } = require('./_lib/evolution');
const { runReminderCycle } = require('./_lib/reminders');

module.exports = async function handler(req, res) {
  const key = req.query?.key || req.headers['x-reminder-key'];
  if (!process.env.REMINDER_KEY || key !== process.env.REMINDER_KEY) {
    return res.status(401).json({ error: 'unauthorized' });
  }

  try {
    await runReminderCycle(sendWhatsApp);
    return res.status(200).json({ ok: true, ran: new Date().toISOString() });
  } catch (e) {
    console.error('❌ Reminder error:', e.message);
    return res.status(500).json({ ok: false, error: e.message });
  }
};
