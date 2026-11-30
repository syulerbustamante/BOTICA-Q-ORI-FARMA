create table public.qori_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (length(username) between 1 and 80),
  full_name text not null,
  role text not null check (role in ('ADMIN', 'VENDEDOR')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.qori_store (
  id boolean primary key default true check (id),
  revision bigint not null default 0,
  state jsonb not null check (
    jsonb_typeof(state) = 'object'
    and not (state ? 'users')
  )
);

create table public.qori_operation (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  result jsonb not null,
  primary key (user_id, request_id)
);

alter table public.qori_staff enable row level security;
alter table public.qori_store enable row level security;
alter table public.qori_operation enable row level security;

revoke all on public.qori_staff, public.qori_store, public.qori_operation from anon, authenticated;
grant select on public.qori_staff, public.qori_store, public.qori_operation to service_role;
grant insert, update, delete on public.qori_staff to service_role;

create function public.qori_commit(
  actor uuid,
  request uuid,
  expected_revision bigint,
  next_state jsonb,
  operation_result jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.qori_staff where user_id = actor and active) then
    raise exception 'Inactive staff account' using errcode = '42501';
  end if;

  if expected_revision is null then
    if not exists (
      select 1 from public.qori_staff where user_id = actor and active and role = 'ADMIN'
    ) then
      raise exception 'Administrator required' using errcode = '42501';
    end if;
    insert into public.qori_store (state) values (next_state)
    on conflict (id) do nothing;
  else
    update public.qori_store
      set state = next_state, revision = revision + 1
      where id and revision = expected_revision;
  end if;

  if not found then
    return false;
  end if;

  insert into public.qori_operation (user_id, request_id, result)
  values (actor, request, operation_result);
  return true;
end;
$$;

revoke all on function public.qori_commit(uuid, uuid, bigint, jsonb, jsonb)
from public, anon, authenticated;
grant execute on function public.qori_commit(uuid, uuid, bigint, jsonb, jsonb)
to service_role;
