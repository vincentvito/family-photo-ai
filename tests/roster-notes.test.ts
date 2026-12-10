import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";

import { schema } from "../src/lib/db";
import { ROSTER_NOTES_MAX_LENGTH } from "../src/lib/roster-constants";
import { addPerson, listRoster, updatePerson } from "../src/lib/roster-queries";
import {
  ROSTER_NOTES_TOO_LONG_MESSAGE,
  rosterCreateBodySchema,
  rosterPatchBodySchema,
} from "../src/lib/roster-validation";

test("ROSTER_NOTES_MAX_LENGTH is 120", () => {
  assert.equal(ROSTER_NOTES_MAX_LENGTH, 120);
});

test("rosterCreateBodySchema accepts optional sanitized notes and rejects over-length or unknown keys", () => {
  const withNotes = rosterCreateBodySchema.safeParse({
    name: "Mochi",
    role: "pet",
    notes: "  golden\tretriever,\nwhite   chest\u0000 patch\u0007\u007f  ",
  });
  assert.equal(withNotes.success, true);
  assert.equal(withNotes.data.notes, "golden retriever, white chest patch");

  const withBlankNotes = rosterCreateBodySchema.safeParse({
    name: "Ada",
    role: "adult",
    notes: "   \n\t  ",
  });
  assert.equal(withBlankNotes.success, true);
  assert.equal(withBlankNotes.data.notes, null);

  const withoutNotes = rosterCreateBodySchema.safeParse({
    name: "Leo",
    role: "child",
  });
  assert.equal(withoutNotes.success, true);
  assert.equal(withoutNotes.data.notes, undefined);

  const exactLimit = rosterCreateBodySchema.safeParse({
    name: "Sam",
    role: "adult",
    notes: "a".repeat(120),
  });
  assert.equal(exactLimit.success, true);
  assert.equal(exactLimit.data.notes?.length, 120);

  const overLimit = rosterCreateBodySchema.safeParse({
    name: "Sam",
    role: "adult",
    notes: "a".repeat(121),
  });
  assert.equal(overLimit.success, false);
  assert.equal(overLimit.error.issues[0]?.message, ROSTER_NOTES_TOO_LONG_MESSAGE);

  const unknownKey = rosterCreateBodySchema.safeParse({
    name: "Sam",
    role: "adult",
    notes: "round glasses",
    extra: "nope",
  });
  assert.equal(unknownKey.success, false);
});

test("rosterPatchBodySchema supports updating, clearing with null, omitting notes, and rejects over-length or unknown keys", () => {
  const clearNotes = rosterPatchBodySchema.safeParse({
    notes: null,
  });
  assert.equal(clearNotes.success, true);
  assert.equal(clearNotes.data.notes, null);

  const clearBlank = rosterPatchBodySchema.safeParse({
    notes: "   ",
  });
  assert.equal(clearBlank.success, true);
  assert.equal(clearBlank.data.notes, null);

  const omitNotes = rosterPatchBodySchema.safeParse({
    role: "adult",
  });
  assert.equal(omitNotes.success, true);
  assert.equal(omitNotes.data.notes, undefined);

  const overLimit = rosterPatchBodySchema.safeParse({
    notes: "b".repeat(121),
  });
  assert.equal(overLimit.success, false);
  assert.equal(overLimit.error.issues[0]?.message, ROSTER_NOTES_TOO_LONG_MESSAGE);

  const unknownKey = rosterPatchBodySchema.safeParse({
    notes: "curly hair",
    unexpected: true,
  });
  assert.equal(unknownKey.success, false);
});

test("addPerson, listRoster, and updatePerson persist, preserve, and clear people.notes", async () => {
  const pg = new PGlite();
  const previous = globalThis.__db;
  globalThis.__db = drizzle(pg, { schema }) as unknown as NonNullable<typeof globalThis.__db>;
  try {
    await pg.exec(`
      create schema familyphotoai;
      create table familyphotoai.people (
        id text primary key,
        user_id text not null,
        name text not null,
        role text not null,
        notes text,
        created_at timestamp not null default now()
      );
      create table familyphotoai.photos (
        id text primary key,
        person_id text not null references familyphotoai.people(id) on delete cascade,
        file_name text not null,
        width integer not null,
        height integer not null,
        is_primary boolean not null default false,
        created_at timestamp not null default now()
      );
    `);

    const created = await addPerson({
      userId: "user-1",
      name: "Mochi",
      role: "pet",
      notes: "  golden retriever,\nwhite chest patch  ",
    });
    assert.equal(created.notes, "golden retriever, white chest patch");

    const rosterAfterCreate = await listRoster("user-1");
    assert.equal(rosterAfterCreate.length, 1);
    assert.equal(rosterAfterCreate[0]?.person.notes, "golden retriever, white chest patch");

    await updatePerson({
      userId: "user-1",
      id: created.id,
      notes: "orange tabby cat",
    });
    const rosterAfterUpdate = await listRoster("user-1");
    assert.equal(rosterAfterUpdate[0]?.person.notes, "orange tabby cat");

    // Omitting notes on PATCH leaves existing notes untouched
    await updatePerson({
      userId: "user-1",
      id: created.id,
      name: "Mochi Jr",
    });
    const rosterAfterNameOnly = await listRoster("user-1");
    assert.equal(rosterAfterNameOnly[0]?.person.name, "Mochi Jr");
    assert.equal(rosterAfterNameOnly[0]?.person.notes, "orange tabby cat");

    // Passing notes: null explicitly clears stored notes
    await updatePerson({
      userId: "user-1",
      id: created.id,
      notes: null,
    });
    const rosterAfterClear = await listRoster("user-1");
    assert.equal(rosterAfterClear[0]?.person.notes, null);
  } finally {
    globalThis.__db = previous;
    await pg.close();
  }
});
