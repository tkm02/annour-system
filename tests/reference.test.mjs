import { test } from "node:test";
import assert from "node:assert/strict";

import { referenceCourte } from "../lib/reference.ts";

test("référence courte : dernier segment précédé de #", () => {
  assert.equal(referenceCourte("STAND-ANNOUR26-JNZ4WM"), "#JNZ4WM");
  assert.equal(referenceCourte("ABC123"), "#ABC123");
  assert.equal(referenceCourte("STAND-"), "#STAND");
  assert.equal(referenceCourte(""), "—");
  assert.equal(referenceCourte(null), "—");
});
