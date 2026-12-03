-- Tabla para guardar las sesiones de conversación del bot en Vercel (Serverless)
create table if not exists public.bot_sessions (
  phone text primary key,
  history jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
