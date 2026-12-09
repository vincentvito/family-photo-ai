import assert from "node:assert/strict";
import test from "node:test";
import { daysUntilChristmas } from "../src/lib/christmas-season";

test("counts down to Christmas Day during the card season", () => {
  assert.equal(daysUntilChristmas(new Date("2026-12-09T08:00:00Z")), 16);
  assert.equal(daysUntilChristmas(new Date("2026-11-01T00:00:00Z")), 54);
  assert.equal(daysUntilChristmas(new Date("2026-12-24T23:59:59Z")), 1);
  assert.equal(daysUntilChristmas(new Date("2026-12-25T12:00:00Z")), 0);
});

test("is off outside 1 November – 25 December", () => {
  assert.equal(daysUntilChristmas(new Date("2026-10-31T23:59:59Z")), null);
  assert.equal(daysUntilChristmas(new Date("2026-12-26T00:00:00Z")), null);
  assert.equal(daysUntilChristmas(new Date("2027-01-05T10:00:00Z")), null);
  assert.equal(daysUntilChristmas(new Date("2027-06-15T10:00:00Z")), null);
});
