import { sql } from "drizzle-orm";
import { vi } from "vitest";

import { db } from "@/db";

/**
 * Makes inserting a hole for the course named `courseName` raise, until the
 * returned function removes the trigger. Scoped to that course so other
 * course writes keep working.
 */
export async function failCourseHoleInserts(courseName: string) {
  // The name lives in a table, not the function body: a plpgsql body can't
  // take bind parameters.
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

/**
 * Makes every `db.select` throw, as if the database were down. The project
 * config restores the spy after the test.
 */
export function failSelects() {
  vi.spyOn(db, "select").mockImplementation(() => {
    throw new Error("db down");
  });
}
