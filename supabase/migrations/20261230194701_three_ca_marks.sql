-- A school can use one, two or three continuous-assessment marks. The existing "ca" column is the 1st CA;
-- these are the 2nd and 3rd. A CA whose maximum is 0 in the grading set-up is simply not used.
alter table public.scores
  add column ca2 numeric(6, 2) check (ca2 >= 0),
  add column ca3 numeric(6, 2) check (ca3 >= 0);
