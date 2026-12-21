// From the repository root in a disposable checkout:
// npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4
// node tests/sql/enrollment-roles.mjs
// No external DB connection. Tests the two class migrations, not Auth, RPC or Edge Functions.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
const migration = name => db.exec(readFileSync('supabase/migrations/' + name + '.sql', 'utf8'))
const id = n => "'00000000-0000-0000-0000-" + String(n).padStart(12, '0') + "'"
const scalar = async sql => Object.values((await db.query(sql)).rows[0])[0]
async function denied(sql, code, pattern) {
  await assert.rejects(db.query(sql), e => e.code === code && pattern.test(e.message))
}
const enroll = (doc, student, branch, year = 2026) =>
  'insert into v9_class_enrollments(document_id,student_id,branch_id,year_start) values (' +
  [id(doc), id(student), id(branch), year].join(',') + ')'

try {
  // Minimal dependencies. Session settings stand in for Supabase identity helpers.
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema private;
    grant usage on schema private to authenticated;
    create table branches(id uuid primary key, organization_id int);
    create table students(id uuid primary key, branch_id uuid references branches);
    create function private.my_role() returns text language sql stable as
      $$ select current_setting('fixture.role') $$;
    create function private.my_branch_id() returns uuid language sql stable as
      $$ select nullif(current_setting('fixture.branch'),'')::uuid $$;
    alter table students enable row level security;
    grant select on students to authenticated;
    create policy read_students_in_scope on students for select to authenticated using (
      (branch_id = private.my_branch_id() and private.my_role()='methodologist')
      or id = nullif(current_setting('fixture.student'),'')::uuid
    );
  `)
  await migration('v9_class_documents')
  for (const b of [1,2,3]) {
    await db.exec(`
      insert into branches values (${id(b)},${b===3?2:1});
      insert into students values (${id(10+b)},${id(b)}),(${id(20+b)},${id(b)});
      insert into v9_class_documents(id,branch_id,year_start,grade,class_letter,status)
        values (${id(30+b)},${id(b)},2026,1,'А','active');
      ${enroll(30+b,10+b,b)};
    `)
  }
  async function login(role,b) {
    await db.exec(`reset role; set fixture.role='${role}';
      set fixture.branch=${role==='methodologist'||role==='student'?id(b):"''"};
      set fixture.student=${role==='student'?id(10+b):"''"};
      set role authenticated;`)
    assert.equal(await scalar('select current_user'),'authenticated')
  }
  await login('methodologist',1)
  // Before the fix only the composite FK rejects a mismatched year.
  await denied(enroll(31,21,1,2027),'23503',/v9_enrollment_document_fk/)
  await db.exec('reset role')
  await migration('20261221120000_v9_enrollment_scope')
  for (const role of ['system_admin','organization_admin','methodologist','student']) {
    for (const b of [1,2,3]) {
      await login(role,b)
      const method = role==='methodologist'
      for (const table of ['v9_class_documents','v9_class_enrollments']) {
        assert.equal(await scalar('select count(*)::int from '+table),method?1:0)
        assert.equal(await scalar('select count(*)::int from '+table+' where branch_id <> '+id(b)),0)
      }
      const visible = (await db.query('select id::text from students order by id')).rows.map(r=>r.id)
      assert.deepEqual(visible,(method?[10+b,20+b]:role==='student'?[10+b]:[]).map(n=>id(n).slice(1,-1)))
      for (const target of [1,2,3]) {
        const insert = enroll(30+target,20+target,target)
        if (method && target===b) {
          await denied(enroll(30+b,20+b,b,2027),'42501',/row-level security/)
          await db.query(insert)
          assert.equal((await db.query('delete from v9_class_enrollments where student_id='+id(20+b))).affectedRows,1)
        } else {
          // BEFORE trigger cannot see a document outside the session scope.
          await denied(insert,'P0001',/Состав завершённого/)
          assert.equal((await db.query('delete from v9_class_enrollments where branch_id='+id(target))).affectedRows,0)
          if (method) {
            await denied(enroll(30+b,20+target,target),'42501',/row-level security/)
            await denied(enroll(30+b,20+target,b),'23503',/v9_enrollment_student_branch_fk/)
          }
        }
      }
    }
    console.log(role,'OK')
  }
  await db.exec('reset role')
  assert.equal(await scalar('select count(*)::int from v9_class_enrollments'),3)
  for (const b of [1,2,3]) {
    assert.equal(await scalar('select count(*)::int from v9_class_enrollments where document_id='+id(30+b)+' and student_id='+id(10+b)),1)
  }
  console.log('Original enrollments intact')
} finally {
  await db.close()
}
