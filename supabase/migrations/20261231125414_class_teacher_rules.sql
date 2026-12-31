-- Among teachers, only a class's own class teacher (or 2nd class teacher) marks its register and
-- fills its report cards. The school's management can still do both for any class.
create function private.is_class_teacher(p_classroom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.classrooms c
    join public.staff st on st.id in (c.class_teacher_id, c.second_teacher_id)
    where c.id = p_classroom and st.user_id = (select auth.uid()) and st.status = 'active'
  );
$$;
create function private.is_class_teacher_of(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_class_teacher((select s.classroom_id from public.students s where s.id = p_student));
$$;
revoke all on function private.is_class_teacher(uuid), private.is_class_teacher_of(uuid) from public, anon;
grant execute on function private.is_class_teacher(uuid), private.is_class_teacher_of(uuid) to authenticated, service_role;

drop policy attendance_insert on public.attendance;
drop policy attendance_update on public.attendance;
create policy attendance_insert on public.attendance for insert to authenticated
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher_of(student_id)));
create policy attendance_update on public.attendance for update to authenticated
  using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher_of(student_id)))
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher_of(student_id)));

drop policy report_cards_insert on public.report_cards;
drop policy report_cards_update on public.report_cards;
create policy report_cards_insert on public.report_cards for insert to authenticated
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)));
create policy report_cards_update on public.report_cards for update to authenticated
  using (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)))
  with check (private.is_mgmt(school_id) or (private.is_staff(school_id) and private.is_class_teacher(classroom_id)));
