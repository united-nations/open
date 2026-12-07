import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import profiles from "../../../config/features.json" with { type: "json" };

test("full enables all flags; preview keeps UNINFO disabled", () => {
  const keys = Object.keys(profiles.public).sort();
  assert.equal(profiles.preview.uninfo, false);
  assert.equal(profiles.public.pooledFunds, false);
  assert.equal(profiles.preview.pooledFunds, true);
  assert.equal(profiles.full.pooledFunds, true);
  for (const variant of ["public", "preview", "full"]) {
    assert.deepEqual(Object.keys(profiles[variant]).sort(), keys);
    assert.ok(
      Object.values(profiles[variant]).every(
        (value) => typeof value === "boolean",
      ),
    );
  }
  assert.ok(Object.values(profiles.full).every((value) => value === true));
});

test("frontend resolves each build profile and its route visibility", () => {
  for (const variant of ["public", "preview", "full"]) {
    const actual = JSON.parse(
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
      import { moduleAt } from './src/lib/tests/moduleAt.mjs';
      const { SITE_VARIANT, FEATURES } = await moduleAt('src/lib/featureFlags.ts');
      const { isRouteEnabled, visibleSecretariatNav, visibleSystemNav } = await moduleAt('src/lib/navigation.ts');
      console.log(JSON.stringify({ variant: SITE_VARIANT, flags: FEATURES,
        nav: visibleSecretariatNav(), systemNav: visibleSystemNav(),
        pooledFunds: isRouteEnabled('/system/pooled-funds/'),
        fundingCompact: isRouteEnabled('/system/funding-compact/'),
        peaceOperations: isRouteEnabled('/secretariat/peacekeeping-budget/peace-operations/') }));
    `,
        ],
        {
          env: { ...process.env, NEXT_PUBLIC_SITE_VARIANT: variant },
          encoding: "utf8",
        },
      ),
    );
    assert.equal(actual.variant, variant);
    assert.equal(
      actual.systemNav.some((item) => item.href === "/system/pooled-funds"),
      variant !== "public",
    );
    assert.equal(actual.pooledFunds, variant !== "public");
    assert.equal(actual.fundingCompact, variant !== "public");
    assert.equal(
      actual.systemNav.some((item) => item.href === "/system/funding-compact"),
      variant !== "public",
    );
    assert.deepEqual(actual.flags, profiles[variant]);
    if (variant === "public") {
      assert.deepEqual(actual.nav, []);
      assert.deepEqual(actual.systemNav, []);
    }
    assert.equal(
      actual.systemNav.some((item) => item.href === "/system/personnel"),
      false,
    );
    assert.equal(
      actual.peaceOperations,
      profiles[variant].portal &&
        profiles[variant].peaceOperations &&
        profiles[variant].peacekeepingBudget,
    );
    assert.equal(
      actual.nav.some((item) => item.label === "Peace Operations"),
      false,
    );
    const budget = actual.nav.find(
      (item) => item.label === "Peacekeeping Budget",
    );
    if (budget)
      assert.ok(
        budget.aliases.includes(
          "/secretariat/peacekeeping-budget/peace-operations",
        ),
      );
  }
});
