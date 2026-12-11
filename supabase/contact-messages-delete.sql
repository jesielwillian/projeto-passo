-- Execute no SQL Editor do Supabase para permitir que administradores excluam mensagens definitivamente.
-- Sem esta policy, o Supabase pode retornar sucesso sem apagar nenhuma linha por causa do RLS.
alter table public.contact_messages enable row level security;
drop policy if exists "Admins can delete contact messages" on public.contact_messages;
create policy "Admins can delete contact messages"
  on public.contact_messages for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
