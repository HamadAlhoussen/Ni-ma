// Run the real API against an isolated, disposable schema so the no-sponsor case
// never requires deactivating live agreements or changing demo data.
import assert from "node:assert/strict";
import { readFile, rm, mkdtemp } from "node:fs/promises";
import { test } from "node:test";
import { once } from "node:events";
import bcrypt from "bcrypt";
import pg from "pg";
import { register } from "tsx/esm/api";
register();
const schema = `pickup_test_${process.pid}_${Date.now()}`;
process.env.PGOPTIONS = `-c search_path=${schema}`;
process.env.LOG_LEVEL = "error";
const run = "1234567",
  area = "حي الاختبار",
  password = "Sample-12345678",
  orgIds = [];
let base;
function client() {
  let cookie = "";
  let csrf = "";
  const call = async (method, url, body) => {
    const form = body instanceof FormData;
    const res = await fetch(base + url, {
      method,
      headers: {
        "x-forwarded-proto": "https",
        ...(cookie && { cookie }),
        ...(csrf && { "x-csrf-token": csrf }),
        ...(body && !form && { "content-type": "application/json" }),
      },
      body: body && (form ? body : JSON.stringify(body)),
    });
    const set = res.headers.getSetCookie()[0];
    if (set) cookie = set.split(";")[0];
    const json = res.headers.get("content-type")?.includes("json");
    const data = json ? await res.json() : null;
    if (data?.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data };
  };
  call.login = async (email, pass) => {
    await call("GET", "/auth/session");
    assert.equal(
      (await call("POST", "/auth/login", { email, password: pass })).status,
      200,
      email,
    );
    return call;
  };
  return call;
}

const admin = client();
let donor, otherDonor, near, far, vans;
let phone = Number(run) * 10;

async function makeOrg(orgType, key, latitude) {
  const created = await admin("POST", "/admin/organizations", {
    orgType,
    name: `اختبار ${key} ${run}`,
    officialPhone: `+96380${++phone}`,
    address: `${area}، شارع 1`,
    latitude,
    longitude: 36.3,
    contactPerson: "منسق اختبار",
    userFullName: "مستخدم اختبار",
    userEmail: `p2.${key}.${run}@example.test`,
    userPhone: `+96381${++phone}`,
    password,
    ...(orgType === "donor"
      ? { donorType: "restaurant" }
      : { serviceAreas: area }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  orgIds.push(created.data.id);
  await admin("POST", `/admin/organizations/${created.data.id}/verify`);
  await admin("POST", `/admin/organizations/${created.data.id}/status`, {
    status: "active",
  });
  const call = await client().login(`p2.${key}.${run}@example.test`, password);
  call.orgId = created.data.id;
  return call;
}

const addVehicle = async (charity, transportType, capacity) =>
  (await charity("POST", "/charity/vehicles", { transportType, capacity })).data
    .id;

const donation = (over = {}, checklist = {}) => ({
  title: `دفعة اختبار ${run}`,
  foodType: "cooked",
  estimatedQuantity: 50,
  address: `${area}، بناء 2`,
  latitude: 33.5,
  longitude: 36.3,
  coordinatorPhone: "+963900000001",
  pickupWindowStart: new Date(Date.now() - 60_000).toISOString(),
  pickupWindowEnd: new Date(Date.now() + 3 * 3_600_000).toISOString(),
  requiredTransport: "van",
  checklist: {
    packagingCondition: "مغلف",
    storageMethod: "تبريد",
    prepTime: new Date(Date.now() - 3_600_000).toISOString(),
    allergensUnknown: true,
    isPreviouslyServed: false,
    isUnopened: true,
    properStorage: true,
    withinSafeTime: true,
    ...checklist,
  },
  ...over,
});

async function publish(over) {
  const res = await donor("POST", "/donor/batches", donation(over));
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.batch.id;
}
const reserve = (charity, batch, vehicleId) =>
  charity("POST", `/charity/batches/${batch}/reserve`, {
    vehicleId,
    teamConfirmed: true,
  });
const form = (fields) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
};
test("Phase 3: verified impact, privacy, consent, concurrent funding and unfunded pickup", async (t) => {
  const dir = await mkdtemp("/tmp/nima-test-");
  process.env.UPLOAD_DIR = dir;
  const { pool } = await import("../../lib/db/src/index.ts");
  const q = (sql, args) => pool.query(sql, args);
  await q(`create schema ${schema}`);
  let server;
  t.after(async () => {
    server?.close();
    await q(`drop schema ${schema} cascade`);
    await pool.end();
    await rm(dir, { recursive: true, force: true });
  });
  assert.equal(
    (await q("select current_schema() as name")).rows[0].name,
    schema,
  );
  for (const file of ["001_nima_schema", "002_sessions"])
    await q(await readFile(`lib/db/migrations/${file}.sql`, "utf8"));
  await q(
    `insert into users(full_name,phone,email,password_hash,role,status,created_at,updated_at) values('Test','123','test@example.test',$1,'admin','active',now(),now())`,
    [await bcrypt.hash(password, 5)],
  );
  const { default: app } =
    await import("../../artifacts/api-server/src/app.ts");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}/api`;
  await admin.login("test@example.test", password);
  donor = await makeOrg("donor", "donor", 33.5);
  near = await makeOrg("charity", "near", 33.501);
  far = await makeOrg("charity", "far", 33.51);
  const van = await addVehicle(near, "van", 100);
  const photo = new Blob(
    [await readFile("artifacts/nima/public/images/food-meals.jpg")],
    { type: "image/jpeg" },
  );
  const partner = (consent) =>
    donor(
      "POST",
      "/donor/partner",
      form({
        link: "",
        description: "اختبار",
        consent,
        ...(consent === "yes" ? { logo: photo } : {}),
      }),
    );
  const landing = async () => (await client()("GET", "/public/landing")).data;
  assert.equal((await partner("yes")).status, 200);
  assert.equal((await landing()).partners.length, 0);
  assert.equal(
    (
      await admin("PATCH", `/admin/organizations/${donor.orgId}`, {
        isFeatured: true,
      })
    ).status,
    200,
  );
  const logo = "/" + (await landing()).partners[0].logoUrl.replace("api/", "");
  assert.equal((await client()("GET", logo)).status, 200);
  const sponsor = await admin(
    "POST",
    "/admin/sponsors",
    form({
      name: "Test",
      kind: "ngo",
      link: "",
      active: "yes",
      consent: "yes",
      featured: "yes",
      logo: photo,
    }),
  );
  assert.equal(sponsor.status, 200);
  const terms = {
    sponsorId: sponsor.data.id,
    start: "2020-01-01",
    end: "2099-01-01",
    currency: "USD",
    budget: "10.05",
    fee: "0.20",
    active: true,
  };
  const agreement = await admin("POST", "/admin/agreements", terms);
  assert.equal(agreement.status, 200);
  assert.equal((await admin("POST", "/admin/agreements", terms)).status, 409);
  const book = async (vehicle = van) => {
    const r = await reserve(near, await publish(), vehicle);
    assert.equal(r.status, 201);
    return r.data.claim.id;
  };
  const id = await book();
  const collect = (
    id,
    actor = near,
    fields = {
      count: "47",
      reason: "ثلاث عبوات تالفة",
      pickup: photo,
      delivery: photo,
    },
  ) => actor("POST", `/charity/claims/${id}/collect`, form(fields));
  assert.equal((await collect(id, far)).status, 404);
  assert.equal(
    (await collect(id, near, { count: "47", pickup: photo })).status,
    400,
  );
  assert.equal((await collect(id, near, { count: "50" })).status, 400);
  assert.equal(
    (
      await collect(id, near, {
        count: "50",
        pickup: new Blob(["fake"], { type: "image/png" }),
      })
    ).status,
    400,
  );
  const [a, b] = await Promise.all([collect(id), collect(id)]);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.deepEqual(a, b);
  assert.equal(a.data.meals, 47);
  const detail = (await near("GET", `/charity/claims/${id}`)).data;
  assert.equal(detail.claim.hasPickup, true);
  assert.equal(detail.claim.hasDelivery, true);
  assert.equal(detail.claim.varianceReason, "ثلاث عبوات تالفة");
  assert.equal(detail.claim.status, "collected");
  assert.equal(detail.batch.status, "collected");
  assert.equal((await near("GET", "/charity/vehicles")).data[0].isBusy, false);
  for (const who of [near, admin, far, client()])
    assert.equal(
      (await who("GET", `/evidence/${id}/pickup`)).status,
      who === near || who === admin ? 200 : who === far ? 404 : 401,
    );
  const stats = await landing();
  const preview = (await donor("GET", "/donor/partner")).data;
  assert.equal(preview.meals, 47);
  assert.equal(preview.donorType, "restaurant");
  assert.equal(stats.verifiedMeals, 47);
  assert.equal(stats.partners[0].verifiedMeals, 47);
  assert.equal(stats.sponsors.length, 1);
  const dash = async () => (await admin("GET", "/admin/dashboard")).data;
  const report = await dash();
  assert.equal(report.sponsorship.totals[0].accrued, "9.4000");
  assert.equal(report.successfulPickups, 1);
  assert.equal(report.kpis.rescueRate, 100);
  assert.equal(report.kpis.completionRate, 100);
  assert.equal((await donor("GET", "/donor/dashboard")).data.successRate, 100);
  assert.equal(
    (await near("GET", "/charity/dashboard")).data.collectedMeals,
    47,
  );
  assert.equal(
    (
      await admin("POST", "/admin/agreements", {
        ...terms,
        id: agreement.data.id,
        budget: "9.39",
      })
    ).status,
    409,
  );
  const second = await book(),
    third = await book(await addVehicle(near, "van", 60));
  for (const r of await Promise.all([collect(second), collect(third)]))
    assert.equal(r.status, 200);
  const budget = (await admin("GET", "/admin/sponsors")).data.agreements[0];
  assert.equal(budget.remaining, "0.0500");
  assert.equal(budget.meals, 50);
  assert.equal(
    (
      await admin("POST", "/admin/agreements", {
        ...terms,
        id: agreement.data.id,
        active: false,
      })
    ).status,
    200,
  );
  assert.equal((await collect(await book())).status, 200);
  assert.equal((await landing()).partners[0].verifiedMeals, 188);
  assert.equal((await dash()).sponsorship.fundedMeals, 50);
  assert.equal((await landing()).sponsors.length, 0);
  assert.equal((await partner("no")).status, 200);
  assert.equal((await landing()).partners.length, 0);
  assert.equal((await client()("GET", logo)).status, 404);
  const late = await book();
  await q(
    `update claims set reserved_at=now()-interval '21 minutes',expires_at=now()-interval '1 minute' where id=$1`,
    [late],
  );
  assert.equal((await collect(late)).status, 409);
  assert.equal((await q("select * from handovers")).rowCount, 4);
  assert.equal((await q("select * from batch_funding")).rowCount, 2);
  // AT-13: fractional remainder may not buy an extra whole meal.
  assert.equal(
    (await admin("POST", "/admin/agreements", { ...terms, budget: "3.10" }))
      .status,
    200,
  );
  const partial = await collect(await book(), near, {
    count: "50",
    pickup: photo,
  });
  assert.equal(partial.status, 200);
  assert.equal(partial.data.delivery, false);
  const latest = (await admin("GET", "/admin/sponsors")).data.agreements[0];
  assert.equal(latest.meals, 15);
  assert.equal(latest.accrued, "3.0000");
  assert.equal(latest.remaining, "0.1000");
});
