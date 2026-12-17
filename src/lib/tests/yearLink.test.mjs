import assert from "node:assert/strict";
import { test } from "node:test";
import { moduleAt } from "./moduleAt.mjs";

const { withCarried } = await moduleAt("src/lib/yearParam.ts");

test("the carried year and stage go before the fragment", () => {
  assert.equal(
    withCarried(
      "/secretariat/programme-budget/#regular-budget=section-5",
      "?year=2023&stage=approved",
    ),
    "/secretariat/programme-budget/?year=2023&stage=approved#regular-budget=section-5",
  );
  assert.equal(withCarried("/system/", "?year=2020"), "/system/?year=2020");
  assert.equal(withCarried("/system/#entity=UNDP", ""), "/system/#entity=UNDP");
  assert.equal(
    withCarried("/system/?view=list", "?year=2020"),
    "/system/?view=list&year=2020",
  );
});
