-- A class's name now carries its stream ("SSS 1 Science", "SSS 1 Art"), so one year can have several
-- streams without their names clashing. Classes saved the old way (name "SSS 1", stream "Science") are renamed to match.
update public.classrooms
set name = btrim(name) || ' ' || btrim(stream)
where stream is not null and btrim(stream) <> '' and position(lower(btrim(stream)) in lower(name)) = 0;
