create unique index qori_staff_single_admin
  on public.qori_staff (role) where role = 'ADMIN';
