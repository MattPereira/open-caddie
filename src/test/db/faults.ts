import { sql } from "drizzle-orm";
import { vi } from "vitest";

import { db } from "@/db";

export async function failCourseHoleInserts(courseName: string) {
  await db.execute(
    sql.raw(
      "create table fault_course_hole_inserts (course_name text primary key)",
    ),
  );
  await db.execute(
    sql`insert into fault_course_hole_inserts (course_name) values (${courseName})`,
  );
  await db.execute(
    sql.raw(
      "create function fail_course_holes_insert() returns trigger language plpgsql as $$ begin if exists (select 1 from courses c join fault_course_hole_inserts f on f.course_name = c.name where c.id = new.course_id) then raise exception 'forced course_holes insert failure'; end if; return new; end; $$",
    ),
  );
  await db.execute(
    sql.raw(
      "create trigger fail_course_holes_insert before insert on course_holes for each row execute function fail_course_holes_insert()",
    ),
  );
  return async () => {
    await db.execute(
      sql.raw(
        "drop trigger if exists fail_course_holes_insert on course_holes",
      ),
    );
    await db.execute(
      sql.raw("drop function if exists fail_course_holes_insert()"),
    );
    await db.execute(sql.raw("drop table if exists fault_course_hole_inserts"));
  };
}

export function failSelects() {
  vi.spyOn(db, "select").mockImplementation(() => {
    throw new Error("db down");
  });
}

export async function failMatchWrites(courseId: number, code: string) {
  await db.execute(
    sql.raw(
      "create table fault_match_writes (course_id integer primary key, code text not null)",
    ),
  );
  await db.execute(
    sql`insert into fault_match_writes (course_id, code) values (${courseId}, ${code})`,
  );
  await db.execute(
    sql.raw(
      "create function fail_match_writes() returns trigger language plpgsql as $$ declare forced_code text; begin select f.code into forced_code from fault_match_writes f where f.course_id = new.course_id; if forced_code is not null then raise exception 'forced matches write failure' using errcode = forced_code; end if; return new; end; $$",
    ),
  );
  await db.execute(
    sql.raw(
      "create constraint trigger fail_match_writes after insert or update on matches deferrable initially deferred for each row execute function fail_match_writes()",
    ),
  );
  return async () => {
    await db.execute(
      sql.raw("drop trigger if exists fail_match_writes on matches"),
    );
    await db.execute(sql.raw("drop function if exists fail_match_writes()"));
    await db.execute(sql.raw("drop table if exists fault_match_writes"));
  };
}
