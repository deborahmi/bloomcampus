// Runs the migration in a real Postgres engine (PGlite) and checks who can see and change what.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
const db = new PGlite()
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;`)
for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync('supabase/migrations/' + f, 'utf8'))
const U = n => `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`
const [adminA, teachA, teachA2, acctA, studA, adminB, owner] = [1, 2, 3, 4, 5, 6, 7].map(U)
await db.exec(`
  insert into auth.users (id) values ${[1, 2, 3, 4, 5, 6, 7].map(n => `('${U(n)}')`).join(',')};
  insert into private.platform_owners values ('${owner}');
  insert into public.schools (id, name, slug, status) values ('${U(11)}','School A','school-a','active'), ('${U(12)}','School B','school-b','active');
  insert into public.memberships (school_id, user_id, role) values ('${U(11)}','${adminA}','admin'),('${U(11)}','${teachA}','teacher'),('${U(11)}','${teachA2}','teacher'),('${U(11)}','${acctA}','accountant'),('${U(11)}','${studA}','student'),('${U(12)}','${adminB}','admin');
  insert into public.terms (id, school_id, session_year, term_no, starts_on, ends_on, is_current) values ('${U(21)}','${U(11)}',2026,1,'2026-09-14','2026-12-18',true), ('${U(22)}','${U(12)}',2026,1,'2026-09-14','2026-12-18',true);
  insert into public.staff (id, school_id, user_id, surname, first_name) values ('${U(31)}','${U(11)}','${teachA}','Obi','Sam'), ('${U(32)}','${U(11)}','${teachA2}','Eze','Grace');
  insert into public.staff_pay (staff_id, school_id, salary) values ('${U(31)}','${U(11)}',160000), ('${U(32)}','${U(11)}',300000);
  insert into public.classrooms (id, school_id, name, level) values ('${U(41)}','${U(11)}','JSS 2','secondary'), ('${U(42)}','${U(12)}','JSS 2','secondary');
  insert into public.subjects (id, school_id, name) values ('${U(51)}','${U(11)}','Mathematics'), ('${U(52)}','${U(11)}','English');
  insert into public.class_subjects (id, school_id, classroom_id, subject_id, teacher_id) values ('${U(61)}','${U(11)}','${U(41)}','${U(51)}','${U(31)}'), ('${U(62)}','${U(11)}','${U(41)}','${U(52)}','${U(32)}');
  insert into public.parents (id, school_id, name) values ('${U(71)}','${U(11)}','Mrs Eze'), ('${U(72)}','${U(12)}','Mr B');
  insert into public.students (id, school_id, user_id, admission_no, surname, first_name, gender, classroom_id, parent_id) values
    ('${U(81)}','${U(11)}','${studA}','20001','Eze','Chidi','Male','${U(41)}','${U(71)}'), ('${U(82)}','${U(11)}',null,'20002','Bello','Amina','Female','${U(41)}','${U(71)}'), ('${U(83)}','${U(12)}',null,'20001','Other','School','Male','${U(42)}','${U(72)}');
  insert into public.payments (id, school_id, student_id, amount, method) values ('${U(91)}','${U(11)}','${U(81)}',80000,'cash'), ('${U(92)}','${U(11)}','${U(82)}',40000,'cash');`)
let fail = 0
const as = async (who, sql, role = 'authenticated') => {
  await db.exec(`begin; set local role ${role}; select set_config('request.jwt.claim.sub', '${who || ''}', true);`)
  try { const r = await db.query(sql); await db.exec('rollback'); return { rows: r.rows, n: r.affectedRows ?? r.rows.length } }
  catch (e) { await db.exec('rollback'); return { err: e.message } }
}
const check = (name, ok, got) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + JSON.stringify(got))) }
let r
r = await as(adminA, 'select surname from public.students'); check('admin A sees only school A students', r.rows?.length === 2, r)
r = await as(adminB, 'select name from public.schools'); check('admin B sees only school B', r.rows?.length === 1 && r.rows[0].name === 'School B', r)
r = await as(adminB, `select * from public.students where school_id = '${U(11)}'`); check('admin B cannot read school A students', r.rows?.length === 0, r)
r = await as(adminA, `insert into public.students (school_id, admission_no, surname, first_name, gender, classroom_id, parent_id) values ('${U(12)}','X','a','b','Male','${U(42)}','${U(72)}')`); check('admin A cannot add a student to school B', !!r.err, r)
r = await as(adminA, `insert into public.students (school_id, admission_no, surname, first_name, gender, classroom_id, parent_id) values ('${U(11)}','X','a','b','Male','${U(42)}','${U(71)}')`); check('a student cannot be put in another school\'s class', !!r.err, r)
r = await as(teachA, 'select * from public.staff'); check('teacher sees the staff list', r.rows?.length === 2, r)
r = await as(teachA, 'select salary from public.staff_pay'); check('teacher sees only their own pay', r.rows?.length === 1 && +r.rows[0].salary === 160000, r)
r = await as(acctA, 'select * from public.staff_pay'); check('accountant sees all pay', r.rows?.length === 2, r)
r = await as(studA, 'select first_name from public.students'); check('student sees only their own record', r.rows?.length === 1 && r.rows[0].first_name === 'Chidi', r)
r = await as(studA, 'select * from public.staff'); check('student cannot read staff', r.rows?.length === 0, r)
r = await as(studA, 'select * from public.payments'); check('student sees only their own payments', r.rows?.length === 1, r)
r = await as(studA, 'select * from public.scores'); check('student cannot read the scores table', r.rows?.length === 0, r)
r = await as(adminA, `update public.schools set plan = 'premium' where id = '${U(11)}'`); check('school admin cannot change the plan', /permission denied/.test(r.err || ''), r)
r = await as(adminA, `update public.schools set name = 'School A2' where id = '${U(11)}'`); check('school admin can rename the school', r.n === 1, r)
r = await as(teachA, `update public.schools set name = 'Hacked' where id = '${U(11)}'`); check('teacher cannot rename the school', r.n === 0, r)
const ins = (cs) => `insert into public.scores (school_id, term_id, student_id, class_subject_id, ca, exam) values ('${U(11)}','${U(21)}','${U(81)}','${cs}',20,50)`
r = await as(teachA, ins(U(61))); check('teacher can score their own subject', !r.err, r)
r = await as(teachA, ins(U(62))); check('teacher cannot score another teacher\'s subject', !!r.err, r)
r = await as(acctA, ins(U(61))); check('accountant cannot enter scores', !!r.err, r)
await db.exec(`insert into public.score_locks (term_id, class_subject_id, school_id) values ('${U(21)}','${U(61)}','${U(11)}')`)
r = await as(teachA, ins(U(61))); check('submitted scores are locked', !!r.err, r)
r = await as(adminA, ins(U(61))); check('locked scores stay locked for the admin until reopened', !!r.err, r)
r = await as(teachA, `insert into public.payments (school_id, student_id, amount, method) values ('${U(11)}','${U(81)}',1000,'cash')`); check('teacher cannot record a payment', !!r.err, r)
r = await as(acctA, `insert into public.payments (school_id, student_id, amount, method) values ('${U(11)}','${U(81)}',1000,'cash')`); check('accountant can record a payment', !r.err, r)
r = await as(owner, 'select * from public.schools'); check('platform owner sees every school', r.rows?.length === 2, r)
r = await as('', 'select * from public.schools', 'anon'); check('signed-out visitors get nothing', /permission denied/.test(r.err || ''), r)
r = await as(U(99), 'select * from public.students'); check('a signed-in stranger sees nothing', r.rows?.length === 0, r)
r = await as(owner, 'select public.is_platform_owner() as o'); check('owner check says yes for the owner', r.rows?.[0]?.o === true, r)
r = await as(adminA, 'select public.is_platform_owner() as o'); check('owner check says no for a school admin', r.rows?.[0]?.o === false, r)
r = await as(adminA, `update public.schools set plan = 'premium' where id = '${U(11)}'`); check('school admin cannot change the plan', !!r.err, r)
r = await as(adminA, `insert into public.schools (name, slug) values ('x','x')`); check('school admin cannot create a school', !!r.err, r)
r = await as(adminA, `insert into public.memberships (school_id, user_id, role) values ('${U(11)}','${teachA}','principal')`); check('admin can appoint a principal', !r.err, r)
await db.exec(`insert into public.memberships (school_id, user_id, role) values ('${U(11)}','${teachA}','principal')`)
r = await as(adminA, `insert into public.memberships (school_id, user_id, role) values ('${U(11)}','${teachA2}','principal')`); check('a school cannot have two principals', !!r.err, r)
r = await as(adminA, `insert into public.memberships (school_id, user_id, role) values ('${U(11)}','${teachA2}','vice_principal')`); check('a school can have vice principals', !r.err, r)
await db.exec(`update public.schools set status = 'suspended' where id = '${U(11)}'`)
r = await as(adminA, 'select * from public.students'); check('a suspended school is locked for its admin', r.rows?.length === 0, r)
r = await as(teachA, 'select * from public.schools'); check('a suspended school is hidden from its staff', r.rows?.length === 0, r)
r = await as(owner, 'select * from public.students'); check('the owner still sees a suspended school', r.rows?.length === 3, r)
r = await as(adminB, 'select * from public.students'); check('other schools are unaffected by a suspension', r.rows?.length === 1, r)
await db.exec(`update public.schools set status = 'active' where id = '${U(11)}'; update public.schools set status = 'pending' where id = '${U(12)}'`)
const anon = async (sql) => { await db.exec('begin; set local role anon'); const r = await db.query(sql).catch((err) => ({ err })); await db.exec('rollback'); return r }
r = await anon('select name, slug from public.schools'); check('visitors see active schools only', r.rows?.length === 1, r)
r = await anon('select plan from public.schools'); check('visitors cannot read a school plan', !!r.err, r)
r = await anon('select * from public.students'); check('visitors cannot read students', !!r.err, r)
await db.exec(`update public.schools set status = 'active' where id = '${U(12)}'; insert into public.plan_payments (school_id, term_id, students, rate, amount, method, reference) values ('${U(11)}','${U(21)}',10,600,6000,'transfer','a:1'),('${U(12)}','${U(22)}',5,600,3000,'transfer','b:1')`)
r = await as(adminA, 'select * from public.plan_payments'); check('school admin sees only own plan payments', r.rows?.length === 1, r)
r = await as(teachA, 'select * from public.plan_payments'); check('teacher cannot see plan payments', r.rows?.length === 0, r)
r = await as(adminA, `update public.plan_payments set status = 'paid'`); check('school admin cannot mark a plan payment as paid', !!r.err, r)
r = await as(adminA, `insert into public.plan_payments (school_id, term_id, students, rate, amount, method, reference, status) values ('${U(11)}','${U(21)}',1,1,1,'transfer','x','paid')`); check('school admin cannot insert a plan payment directly', !!r.err, r)
r = await as(owner, 'select * from public.plan_payments'); check('owner sees every plan payment', r.rows?.length === 2, r)
r = await as(adminA, `update public.platform_settings set bank_details = 'mine'`); check('school admin cannot change Bloom Campus bank details', !!r.err, r)
await db.exec(`insert into public.school_groups (id, name) values ('${U(90)}','Group A'); update public.schools set group_id = '${U(90)}', branch_name = 'Main' where id = '${U(11)}'`)
r = await as(adminA, 'select * from public.school_groups'); check('a member can see their own school group', r.rows?.length === 1, r)
r = await as(adminB, 'select * from public.school_groups'); check('another school cannot see the group', r.rows?.length === 0, r)
r = await as(adminA, `update public.schools set group_id = null where id = '${U(11)}'`); check('a school admin cannot change the group directly', !!r.err, r)
r = await as(adminA, `insert into public.school_groups (name) values ('x')`); check('a school admin cannot create a group directly', !!r.err, r)
await db.exec(`insert into public.bills (id, school_id, term_id, name, amount) values ('${U(95)}','${U(11)}','${U(21)}','Tuition',80000), ('${U(96)}','${U(12)}','${U(22)}','Tuition',80000)`)
r = await as(acctA, `insert into public.bills (school_id, term_id, name, amount) values ('${U(11)}','${U(21)}','Books',5000)`); check('accountant can add a bill', !r.err, r)
r = await as(teachA2, `insert into public.bills (school_id, term_id, name, amount) values ('${U(11)}','${U(21)}','Books',5000)`); check('teacher cannot add a bill', !!r.err, r)
r = await as(acctA, `select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":30000}]'::jsonb) as id`); check('accountant can record a payment with its receipt', !r.err && !!r.rows?.[0]?.id, r)
await db.exec(`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${acctA}', true);`)
await db.query(`select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":30000}]'::jsonb)`); await db.query(`select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":30000}]'::jsonb)`)
r = await db.query('select number from public.receipts order by number'); await db.exec('rollback')
check('receipts are numbered in order', r.rows.map((x) => x.number).join() === 'RCP-0001,RCP-0002', r.rows)
r = await as(acctA, `select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":20000}]'::jsonb) as id`); check('a payment whose parts do not add up is refused', !!r.err, r)
r = await as(acctA, `select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(96)}","amount":30000}]'::jsonb) as id`); check('a payment cannot go to another school\'s bill', !!r.err, r)
r = await as(teachA2, `select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":30000}]'::jsonb) as id`); check('teacher cannot record a payment through the function', !!r.err, r)
r = await as(adminB, `select public.record_payment('${U(11)}','${U(81)}',30000,'cash','','',now(),'[{"bill_id":"${U(95)}","amount":30000}]'::jsonb) as id`); check('another school cannot record a payment here', !!r.err, r)
r = await as(acctA, `select public.import_payments('${U(11)}', '[{"student_id":"${U(81)}","amount":20000,"method":"cash","paid_at":"2026-09-21T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":20000}]},{"student_id":"${U(82)}","amount":5000,"method":"bank_transfer","paid_at":"2026-09-22T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":5000}]}]'::jsonb) as n`); check('accountant can bring in opening payments', r.rows?.[0]?.n === 2, r)
r = await as(acctA, `select public.import_payments('${U(11)}', '[{"student_id":"${U(81)}","amount":20000,"method":"cash","paid_at":"2026-09-21T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":20000}]},{"student_id":"${U(82)}","amount":5000,"method":"bank_transfer","paid_at":"2026-09-22T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":4000}]}]'::jsonb) as n`); check('one bad row stops the whole opening-payments import', !!r.err, r)
r = await as(teachA2, `select public.import_payments('${U(11)}', '[{"student_id":"${U(81)}","amount":20000,"method":"cash","paid_at":"2026-09-21T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":20000}]},{"student_id":"${U(82)}","amount":5000,"method":"bank_transfer","paid_at":"2026-09-22T12:00:00Z","allocations":[{"bill_id":"${U(95)}","amount":5000}]}]'::jsonb) as n`); check('teacher cannot bring in payments', !!r.err, r)
r = await as(adminA, 'select * from public.platform_secrets'); check('a school admin cannot read the Paystack key', !!r.err, r)
r = await as(owner, 'select * from public.platform_secrets'); check('even the owner\'s browser cannot read the Paystack key', !!r.err, r)
r = await anon('select * from public.platform_secrets'); check('visitors cannot read the Paystack key', !!r.err, r)
await db.exec(`insert into public.payments (id, school_id, student_id, amount, method, status, reference) values ('${U(97)}','${U(11)}','${U(81)}',5000,'bank_transfer','pending_review','T1'); insert into public.school_secrets (school_id, paystack_secret) values ('${U(11)}','sk_test_x'); insert into public.school_pay_settings (school_id, bank_name, account_number, account_name) values ('${U(11)}','GTBank','0123456789','School A')`)
r = await as(studA, `select public.confirm_payment('${U(97)}') as n`); check('a student cannot confirm their own transfer', !r.rows?.[0]?.n, r)
r = await as(teachA2, `select public.confirm_payment('${U(97)}') as n`); check('a teacher cannot confirm a transfer', !r.rows?.[0]?.n, r)
r = await as(adminB, `select public.confirm_payment('${U(97)}') as n`); check('another school cannot confirm a transfer', !r.rows?.[0]?.n, r)
r = await as(acctA, `select public.confirm_payment('${U(97)}') as n`); check('the accountant confirms a transfer and it gets a receipt', /^RCP-\d{4}$/.test(r.rows?.[0]?.n ?? ''), r)
r = await as(adminA, 'select * from public.school_secrets'); check('even the school admin\'s browser cannot read the school Paystack key', !!r.err, r)
r = await as(studA, 'select bank_name from public.school_pay_settings'); check('a student can see the school bank account to pay into', r.rows?.length === 1, r)
r = await as(adminB, 'select bank_name from public.school_pay_settings'); check('another school cannot see this school\'s bank account', r.rows?.length === 0, r)
r = await as(acctA, `update public.school_pay_settings set account_number = '9999999999'`); check('only the school admin can change the bank account', r.n === 0 || !!r.err, r)
r = await as(adminA, `select public.school_context('school-a') as c`); check('school context gives the admin their school and role', r.rows?.[0]?.c?.school?.slug === 'school-a' && r.rows[0].c.roles.includes('admin') && r.rows[0].c.owner === false, r)
r = await as(adminB, `select public.school_context('school-a') as c`); check('school context is empty for another school', !r.rows?.[0]?.c, r)
r = await as(owner, `select public.school_context('school-a') as c`); check('school context marks the owner', r.rows?.[0]?.c?.owner === true && r.rows[0].c.roles.length === 0, r)
await db.exec(`insert into public.class_subjects (id, school_id, classroom_id, subject_id) select '${U(98)}', '${U(11)}', c.id, s.id from public.classrooms c, public.subjects s where c.school_id = '${U(11)}' and s.school_id = '${U(11)}' and not exists (select 1 from public.class_subjects x where x.classroom_id = c.id and x.subject_id = s.id) limit 1`)
const csA = (await db.query(`select id, classroom_id from public.class_subjects where school_id = '${U(11)}' limit 1`)).rows[0]
const slot = `insert into public.timetable_slots (classroom_id, weekday, period, school_id, class_subject_id) values ('${csA.classroom_id}', 1, 1, '${U(11)}', '${csA.id}')`
r = await as(adminA, slot); check('management can set the timetable', !r.err, r)
r = await as(teachA2, slot); check('a teacher cannot change the timetable', !!r.err, r)
r = await as(adminB, slot); check('another school cannot write this school\'s timetable', !!r.err, r)
await db.exec(slot)
r = await as(studA, 'select * from public.timetable_slots'); check('a student can read their school\'s timetable', r.rows?.length === 1, r)
r = await as(adminB, 'select * from public.timetable_slots'); check('another school cannot read this school\'s timetable', r.rows?.length === 0, r)
r = await as(teachA2, `insert into public.timetable_settings (school_id) values ('${U(11)}')`); check('a teacher cannot set the period times', !!r.err, r)
r = await as(adminA, `insert into public.timetable_slots (classroom_id, weekday, period, school_id, label) values ('${csA.classroom_id}', 3, 9, '${U(11)}', 'Clubs')`); check('a period can hold an activity instead of a subject', !r.err, r)
r = await as(adminA, `insert into public.timetable_slots (classroom_id, weekday, period, school_id) values ('${csA.classroom_id}', 3, 8, '${U(11)}')`); check('a period cannot be saved with nothing in it', !!r.err, r)
r = await as(adminA, `insert into public.timetable_slots (classroom_id, weekday, period, school_id, class_subject_id, label) values ('${csA.classroom_id}', 3, 7, '${U(11)}', '${csA.id}', 'Clubs')`); check('a period cannot hold a subject and an activity together', !!r.err, r)
const hw = `insert into public.homework (school_id, class_subject_id, due_on, tasks) values ('${U(11)}', '${csA.id}', '2027-01-20', '[{"text":"Ex 1","marks":5}]')`
r = await as(adminA, hw); check('management can set homework', !r.err, r)
r = await as(studA, hw); check('a student cannot set homework', !!r.err, r)
r = await as(adminB, hw); check('another school cannot set homework here', !!r.err, r)
await db.exec(`insert into public.attendance (student_id, day, school_id, status) values ('${U(81)}', '2026-12-01', '${U(11)}', 'present'), ('${U(82)}', '2026-12-01', '${U(11)}', 'absent')`)
r = await as(studA, 'select * from public.attendance'); check('a student sees only their own attendance', r.rows?.length === 1, r)
r = await as(studA, `update public.attendance set status = 'present'`); check('a student cannot change attendance', r.n === 0 || !!r.err, r)
r = await as(teachA2, `insert into public.attendance (student_id, day, school_id, status) values ('${U(81)}', '2026-12-02', '${U(11)}', 'late')`); check('a teacher can mark the register', !r.err, r)
r = await as(teachA2, `insert into public.staff_attendance (staff_id, day, school_id, time_in) select id, '2026-12-02', '${U(11)}', '08:00' from public.staff where school_id = '${U(11)}' limit 1`); check('a teacher cannot write the staff time book', !!r.err || r.n === 0, r)
r = await as(studA, 'select * from public.daily_reports'); check('a student cannot read daily reports', (r.rows?.length ?? 0) === 0, r)
const acc = (id, label, main) => `insert into public.school_bank_accounts (id, school_id, label, bank_name, account_number, account_name, is_main) values ('${id}', '${U(11)}', '${label}', 'GTBank', '0123456789', 'Bloom School', ${main})`
r = await as(acctA, acc(U(97), 'School fees', true)); check('an accountant cannot add a bank account', !!r.err, r)
r = await as(adminB, acc(U(97), 'School fees', true)); check('another school cannot add a bank account here', !!r.err, r)
await db.exec(acc(U(97), 'School fees', true)); await db.exec(acc(U(98), 'PTA', false))
r = await db.query(acc(U(99), 'Excursion', true)).catch((err) => ({ err })); check('a school cannot have two main accounts', !!r.err, r)
r = await db.query(acc(U(99), 'pta', false)).catch((err) => ({ err })); check('two accounts cannot share a name', !!r.err, r)
r = await as(studA, 'select * from public.school_bank_accounts'); check('a student can see the school bank accounts', r.rows?.length === 2, r)
r = await as(adminB, 'select * from public.school_bank_accounts'); check('another school cannot see these bank accounts', r.rows?.length === 0, r)
r = await as(acctA, `select public.set_main_account('${U(98)}') as ok`); check('an accountant cannot change the main account', r.rows?.[0]?.ok !== true, r)
await db.exec('begin'); await db.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${adminA}', true)`)
r = await db.query(`select public.set_main_account('${U(98)}') as ok`).catch((err) => ({ err })); const mains = await db.query(`select label from public.school_bank_accounts where is_main and school_id = '${U(11)}'`).catch((err) => ({ err })); await db.exec('rollback')
check('the admin can change the main account', r.rows?.[0]?.ok === true && mains.rows?.length === 1 && mains.rows[0].label === 'PTA', { r, mains })
await db.exec(`update public.bills set account_id = '${U(98)}' where id = '${U(95)}'; delete from public.school_bank_accounts where id = '${U(98)}'`)
r = await db.query(`select account_id, school_id from public.bills where id = '${U(95)}'`); check('removing an account leaves its bills in place', r.rows?.[0]?.account_id === null && r.rows[0].school_id === U(11), r)
const pn = `insert into public.platform_notices (title, body) values ('x', 'y')`
r = await as(adminA, pn); check('a school admin cannot post a Bloom Campus notice', !!r.err, r)
r = await as(owner, pn); check('the owner can post a Bloom Campus notice', !r.err, r)
await db.exec(`insert into public.platform_notices (title, body, audience, school_ids) values ('All', 'b', 'everyone', null), ('Admins', 'b', 'admins', null), ('Staff of B', 'b', 'staff', '{${U(12)}}'), ('Everyone in A', 'b', 'everyone', '{${U(11)}}')`)
r = await as(studA, 'select title from public.platform_notices order by title'); check('a student sees only notices for everyone in their school', r.rows?.map((x) => x.title).join() === 'All,Everyone in A', r)
r = await as(adminB, 'select title from public.platform_notices order by title'); check('an admin sees admin notices and their own school only', r.rows?.map((x) => x.title).join() === 'Admins,All,Staff of B', r)
r = await anon('select * from public.platform_notices'); check('the public cannot read Bloom Campus notices', !!r.err || r.rows?.length === 0, r)
const ln = `insert into public.lesson_notes (school_id, class_subject_id, week, topic, body) values ('${U(11)}', '${csA.id}', 1, 'Cells', 'Notes')`
r = await as(adminA, ln); check('management can write a lesson note', !r.err, r)
r = await as(studA, ln); check('a student cannot write a lesson note', !!r.err, r)
r = await as(adminB, ln); check('another school cannot write a lesson note here', !!r.err, r)
const nl = `insert into public.newsletters (school_id, title, body) values ('${U(11)}', 'Welcome', 'Dear parents')`
r = await as(adminA, nl); check('management can write a newsletter', !r.err, r)
r = await as(teachA2, nl); check('a teacher cannot write a newsletter', !!r.err, r)
await db.exec(nl + `; insert into public.expenses (school_id, item, amount) values ('${U(11)}', 'Diesel', 50000); insert into public.payroll_runs (school_id, month, status) values ('${U(11)}', '2026-11', 'submitted'), ('${U(11)}', '2026-10', 'verified')`)
r = await as(studA, 'select * from public.newsletters'); check('a student can read the newsletters', r.rows?.length === 1, r)
r = await as(adminB, 'select * from public.newsletters'); check('another school cannot read these newsletters', r.rows?.length === 0, r)
r = await as(teachA2, 'select * from public.expenses'); check('a teacher cannot see expenses', (r.rows?.length ?? 0) === 0, r)
r = await as(acctA, 'select * from public.expenses'); check('the accountant sees expenses', r.rows?.length === 1, r)
r = await as(adminB, 'select * from public.expenses'); check('another school cannot see these expenses', (r.rows?.length ?? 0) === 0, r)
r = await as(acctA, `insert into public.payroll_runs (school_id, month, status) values ('${U(11)}', '2026-12', 'submitted')`); check('the accountant can submit a payroll', !r.err, r)
r = await as(acctA, `insert into public.payroll_runs (school_id, month, status) values ('${U(11)}', '2026-12', 'verified')`); check('the accountant cannot create a verified payroll', !!r.err, r)
r = await as(acctA, `update public.payroll_runs set status = 'verified' where month = '2026-11'`); check('the accountant cannot verify a payroll', !!r.err || r.n === 0, r)
r = await as(acctA, `update public.payroll_runs set status = 'draft', total = 1 where month = '2026-10'`); check('the accountant cannot change a verified payroll', !!r.err || r.n === 0, r)
r = await as(adminA, `update public.payroll_runs set status = 'verified' where month = '2026-11'`); check('the admin can verify a payroll', !r.err && r.n === 1, r)
r = await as(teachA2, 'select * from public.payroll_runs'); check('a teacher cannot see the payroll', (r.rows?.length ?? 0) === 0, r)
const cbt = (status) => `insert into public.cbt_tests (id, school_id, class_subject_id, term_id, title, status, questions) values ('${U(60)}', '${U(11)}', '${csA.id}', '${U(21)}', 'Quiz', '${status}', '[{"q":"1+1","options":["1","2","3","4"],"answer":1,"marks":1}]')`
r = await as(adminA, cbt('verified')); check('management can write and verify a test', !r.err, r)
r = await as(studA, cbt('pending')); check('a student cannot write a test', !!r.err, r)
r = await as(adminB, cbt('pending')); check('another school cannot write a test here', !!r.err, r)
await db.exec(cbt('verified') + `; insert into public.cbt_attempts (test_id, student_id, school_id, score, total) values ('${U(60)}', '${U(81)}', '${U(11)}', 1, 1), ('${U(60)}', '${U(82)}', '${U(11)}', 0, 1)`)
r = await as(studA, 'select * from public.cbt_tests'); check('a student cannot read tests (they hold the answers)', (r.rows?.length ?? 0) === 0, r)
r = await as(teachA2, 'select * from public.cbt_tests'); check('a teacher can read tests', r.rows?.length === 1, r)
r = await as(adminB, 'select * from public.cbt_tests'); check('another school cannot read these tests', (r.rows?.length ?? 0) === 0, r)
r = await as(studA, 'select * from public.cbt_attempts'); check('a student sees only their own test result', r.rows?.length === 1, r)
r = await as(studA, `update public.cbt_attempts set score = 99`); check('a student cannot change a test score', !!r.err || r.n === 0, r)
r = await as(studA, `insert into public.cbt_attempts (test_id, student_id, school_id, score, total) values ('${U(60)}', '${U(81)}', '${U(11)}', 9, 9)`); check('a student cannot write a test result', !!r.err, r)
r = await as(adminA, `update public.cbt_attempts set score = 99`); check('staff cannot change a test score either', !!r.err || r.n === 0, r)
console.log(fail ? `\n${fail} FAILED` : '\nall access checks passed'); process.exit(fail ? 1 : 0)
