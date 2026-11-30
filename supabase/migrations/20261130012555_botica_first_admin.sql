create table public.qori_admin_setup (
  id boolean primary key default true check (id),
  email text not null check (email = lower(email))
);

alter table public.qori_admin_setup enable row level security;
revoke all on public.qori_admin_setup from public, anon, authenticated;

create function public.qori_claim_first_admin(account uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.qori_admin_setup where id for update;
  if not found then
    return;
  end if;
  insert into public.qori_staff (user_id, username, full_name, role)
  select u.id, 'ADMIN', 'Botica Q''ori Farma', 'ADMIN'
  from auth.users u join public.qori_admin_setup s on lower(u.email) = s.email
  where u.id = account and u.email_confirmed_at is not null
    and not exists (select 1 from public.qori_staff);

  if found then
    delete from public.qori_admin_setup where id;
  end if;
end;
$$;

revoke all on function public.qori_claim_first_admin(uuid) from public, anon, authenticated;
grant execute on function public.qori_claim_first_admin(uuid) to service_role;
