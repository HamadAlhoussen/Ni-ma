// Auth and authorization checks against the running development app.
// Needs the API workflow running and demo data (pnpm run db:seed).
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const base = `https://${process.env.REPLIT_DEV_DOMAIN}/api`;
const accounts = await readFile(new URL("../../var/demo-accounts.txt", import.meta.url), "utf8");
const password = accounts.match(/Password for all accounts: (\S+)/)[1];

function client() {
  let cookie = "";
  let csrf = "";
  const call = async (method, url, body, { token = true } = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: {
        ...(cookie && { cookie }),
        ...(token && csrf && { "x-csrf-token": csrf }),
        ...(body && { "content-type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
    const set = res.headers.getSetCookie()[0];
    if (set) cookie = set.split(";")[0];
    const data = res.status === 204 ? null : await res.json();
    if (data?.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data, set };
  };
  call.login = async (email, pass = password) => {
    await call("GET", "/auth/session");
    return call("POST", "/auth/login", { email, password: pass });
  };
  return call;
}

test("signed-out visitors cannot read operational data", async () => {
  const call = client();
  for (const url of ["/donor/dashboard", "/charity/dashboard", "/admin/dashboard", "/admin/organizations", "/notifications"]) {
    assert.equal((await call("GET", url)).status, 401, url);
  }
});

test("public landing exposes only approved partners and no private fields", async () => {
  const { status, data } = await client()("GET", "/public/landing");
  assert.equal(status, 200);
  assert.ok(data.verifiedMeals > 0);
  assert.ok(!data.partners.some((p) => ["مطعم بيت الشام", "صالة النخيل"].includes(p.name)));
  assert.doesNotMatch(JSON.stringify(data), /phone|address|evidence|budget/i);
});

test("login needs the CSRF token and a correct password", async () => {
  const call = client();
  await call("GET", "/auth/session");
  const noToken = await call("POST", "/auth/login", { email: "admin@nima.test", password }, { token: false });
  assert.equal(noToken.status, 403);
  assert.equal((await call.login("admin@nima.test", "wrong-password")).status, 401);
});

for (const [email, role] of [["admin@nima.test", "admin"], ["donor1@nima.test", "donor"], ["charity2@nima.test", "charity"]]) {
  test(`${role}: secure session, own dashboard only, logout`, async () => {
    const call = client();
    const login = await call.login(email);
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, role);
    assert.match(login.set, /HttpOnly/i);
    assert.match(login.set, /Secure/i);
    for (const other of ["admin", "donor", "charity"]) {
      assert.equal((await call("GET", `/${other}/dashboard`)).status, other === role ? 200 : 403, other);
    }
    assert.equal((await call("GET", "/admin/organizations")).status, role === "admin" ? 200 : 403);
    assert.equal((await call("POST", "/auth/logout")).status, 204);
    assert.equal((await call("GET", `/${role}/dashboard`)).status, 401);
  });
}

test("blocking an account ends its access immediately (AT-01)", async () => {
  const admin = client();
  await admin.login("admin@nima.test");
  const org = (await admin("GET", "/admin/organizations")).data.find((o) => o.userEmail === "donor5@nima.test");
  const donor = client();
  await donor.login("donor5@nima.test");
  try {
    assert.equal((await admin("POST", `/admin/organizations/${org.id}/status`, { status: "blocked" })).status, 200);
    assert.equal((await donor("GET", "/donor/dashboard")).status, 401);
    assert.equal((await client().login("donor5@nima.test")).status, 401);
  } finally {
    await admin("POST", `/admin/organizations/${org.id}/status`, { status: "active" });
  }
});
