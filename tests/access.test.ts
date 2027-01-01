import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("every admin page checks for the gamemaster before anything else", () => {
  const dir = new URL("../app/routes/admin/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const code = readFileSync(new URL(file, dir), "utf8");
    const bodies = [...code.matchAll(/export async function (loader|action)\(.*\) \{\n\s*(.*)/g)];
    assert.equal(bodies.length, (code.match(/export .*\b(loader|action)\b/g) ?? []).length, file);
    assert.ok(bodies.some(([, name]) => name === "loader"), `${file} has no loader`);
    for (const [, name, first] of bodies) assert.match(first, /await requireGamemaster\(request\);/, `${file}: ${name}`);
  }
});
