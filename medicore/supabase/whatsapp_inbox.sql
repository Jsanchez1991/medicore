-- Tablas para el Inbox tipo WhatsApp y control del agente (Bot Activo / Modo Humano)
create table if not exists public.whatsapp_chats (
  phone text primary key,
  name text,
  bot_active boolean not null default true,
  last_message text,
  last_message_at timestamptz not null default now(),
  unread_count integer not null default 0
);

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  direction text not null check (direction in ('in', 'out')),
  sender text not null check (sender in ('patient', 'bot', 'human')),
  type text not null default 'text',
  body text,
  media_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_messages_phone_created
  on public.whatsapp_messages (phone, created_at asc);

-- Habilitar Realtime para que el chat se actualice al instante
alter publication supabase_realtime add table public.whatsapp_chats;
alter publication supabase_realtime add table public.whatsapp_messages;
