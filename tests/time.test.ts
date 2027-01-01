import assert from "node:assert/strict";
import { test } from "node:test";
import { formatHours, formatTime, fromLocalInput, toLocalInput } from "../app/lib/time.ts";

const utc = (text: string) => Date.parse(text) / 1000;

test("winter times are EST and summer times are EDT", () => {
  assert.equal(fromLocalInput("2027-01-15T19:00"), utc("2027-01-16T00:00Z"));
  assert.equal(fromLocalInput("2027-07-15T19:00"), utc("2027-07-15T23:00Z"));
  assert.match(formatTime(utc("2027-01-16T00:00Z")), /Fri, Jan 15, 2027.*7:00.PM EST/);
  assert.match(formatTime(utc("2027-07-15T23:00Z")), /7:00.PM EDT/);
});

test("midnight survives a round trip", () => {
  assert.equal(toLocalInput(fromLocalInput("2027-03-01T00:00")!), "2027-03-01T00:00");
});

test("a time skipped when the clocks go forward is refused", () => {
  assert.equal(fromLocalInput("2027-03-14T02:30"), null);
  assert.equal(fromLocalInput("2027-03-14T03:30"), utc("2027-03-14T07:30Z"));
});

test("a time repeated when the clocks go back means the first one", () => {
  assert.equal(fromLocalInput("2027-11-07T01:30"), utc("2027-11-07T05:30Z"));
});

test("text that is not a date is refused", () => {
  for (const text of ["", "soon", "2027-02-30T10:00", "2027-13-01T10:00"]) assert.equal(fromLocalInput(text), null);
});

test("hours read naturally, across noon, midnight and the clock change", () => {
  const hours = (start: string, length: number) => formatHours(fromLocalInput(start)!, length * 60);
  assert.equal(hours("2027-01-28T19:00", 3), "7 to 10 pm ET");
  assert.equal(hours("2027-01-28T18:30", 3), "6:30 to 9:30 pm ET");
  assert.equal(hours("2027-01-28T11:00", 4.5), "11 am to 3:30 pm ET");
  assert.equal(hours("2027-01-28T20:00", 4), "8 pm to 12 am ET");
  assert.equal(hours("2027-01-28T19:00", 24), "7 pm to 7 pm ET");
  assert.equal(hours("2027-03-14T01:00", 3), "1 to 5 am ET");
});
