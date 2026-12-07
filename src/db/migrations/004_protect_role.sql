create or replace function prevent_role_change()
returns trigger as $$
begin
  if new.role_id is distinct from old.role_id
     and coalesce(auth.role(), 'service_role') <> 'service_role' then
    raise exception 'role_id can only be changed by an administrator';
  end if;
  return new;
end;
$$ language plpgsql set search_path = public;

drop trigger if exists profiles_protect_role on profiles;
create trigger profiles_protect_role
  before update on profiles
  for each row execute function prevent_role_change();
