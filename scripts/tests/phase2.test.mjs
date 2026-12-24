// Donations, matching and reservations against the running development app.
// Creates its own organizations in a made-up area and removes them afterwards.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, test } from "node:test";
import pg from "pg";

const base = `https://${process.env.REPLIT_DEV_DOMAIN}/api`;
const accounts = await readFile(new URL("../../var/demo-accounts.txt", import.meta.url), "utf8");
const demoPassword = accounts.match(/Password for all accounts: (\S+)/)[1];
const run = Date.now().toString().slice(-7);
const area = `حي الاختبار${run}`;
const password = `Test-${run}-pass`;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const orgIds = [];
const images = [];

function client() {
  let cookie = "";
  let csrf = "";
  const call = async (method, url, body) => {
    const form = body instanceof FormData;
    const res = await fetch(base + url, {
      method,
      headers: {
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
    assert.equal((await call("POST", "/auth/login", { email, password: pass })).status, 200, email);
    return call;
  };
  return call;
}

const admin = client();
let donor, otherDonor, near, far, vans;
let phone = Number(run) * 10;

async function makeOrg(orgType, key, latitude) {
  const created = await admin("POST", "/admin/organizations", {
    orgType, name: `اختبار ${key} ${run}`, officialPhone: `+96380${++phone}`, address: `${area}، شارع 1`,
    latitude, longitude: 36.3, contactPerson: "منسق اختبار", userFullName: "مستخدم اختبار",
    userEmail: `p2.${key}.${run}@example.test`, userPhone: `+96381${++phone}`, password,
    ...(orgType === "donor" ? { donorType: "restaurant" } : { serviceAreas: area }),
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  orgIds.push(created.data.id);
  await admin("POST", `/admin/organizations/${created.data.id}/verify`);
  await admin("POST", `/admin/organizations/${created.data.id}/status`, { status: "active" });
  const call = await client().login(`p2.${key}.${run}@example.test`, password);
  call.orgId = created.data.id;
  return call;
}

const addVehicle = async (charity, transportType, capacity) =>
  (await charity("POST", "/charity/vehicles", { transportType, capacity })).data.id;

const donation = (over = {}, checklist = {}) => ({
  title: `دفعة اختبار ${run}`, foodType: "cooked", estimatedQuantity: 50, address: `${area}، بناء 2`,
  latitude: 33.5, longitude: 36.3, coordinatorPhone: "+963900000001",
  pickupWindowStart: new Date(Date.now() - 60_000).toISOString(),
  pickupWindowEnd: new Date(Date.now() + 3 * 3_600_000).toISOString(),
  requiredTransport: "van",
  checklist: {
    packagingCondition: "مغلف", storageMethod: "تبريد", prepTime: new Date(Date.now() - 3_600_000).toISOString(),
    allergensUnknown: true, isPreviouslyServed: false, isUnopened: true, properStorage: true,
    withinSafeTime: true, ...checklist,
  },
  ...over,
});

async function publish(over) {
  const res = await donor("POST", "/donor/batches", donation(over));
  assert.equal(res.status, 201, JSON.stringify(res.data));
  return res.data.batch.id;
}
const reserve = (charity, batch, vehicleId) =>
  charity("POST", `/charity/batches/${batch}/reserve`, { vehicleId, teamConfirmed: true });
const cancel = (id) => donor("POST", `/batches/${id}/cancel`, { reason: "انتهى الاختبار" });

before(async () => {
  await db.connect();
  await admin.login("admin@nima.test", demoPassword);
  donor = await makeOrg("donor", "donor", 33.5);
  otherDonor = await makeOrg("donor", "other", 33.5);
  near = await makeOrg("charity", "near", 33.501);
  far = await makeOrg("charity", "far", 33.56);
  vans = {
    near: await addVehicle(near, "van", 100),
    near2: await addVehicle(near, "van", 80),
    small: await addVehicle(near, "van", 49),
    car: await addVehicle(near, "car", 200),
    far: await addVehicle(far, "van", 60),
  };
});

after(async () => {
  const q = (text) => db.query(text, [orgIds]);
  const batches = "SELECT id FROM food_batches WHERE donor_id = ANY($1)";
  const users = "SELECT user_id FROM organizations WHERE id = ANY($1)";
  const ids = (await q(users)).rows.map((r) => r.user_id);
  await q(`DELETE FROM notifications WHERE batch_id IN (${batches}) OR user_id IN (${users})`);
  await q(`DELETE FROM audit_logs WHERE (entity_type = 'food_batch' AND entity_id IN (${batches}))
    OR (entity_type = 'organization' AND entity_id = ANY($1)) OR user_id IN (${users})
    OR (entity_type = 'vehicle' AND entity_id IN (SELECT id FROM vehicles WHERE organization_id = ANY($1)))`);
  await q(`DELETE FROM claims WHERE batch_id IN (${batches})`);
  await q(`DELETE FROM food_safety_checklists WHERE batch_id IN (${batches})`);
  await q("DELETE FROM food_batches WHERE donor_id = ANY($1)");
  await q("DELETE FROM vehicles WHERE organization_id = ANY($1)");
  await q("DELETE FROM organizations WHERE id = ANY($1)");
  for (const table of ["donor_profiles", "charity_profiles"]) {
    await db.query(`DELETE FROM ${table} WHERE user_id = ANY($1)`, [ids]);
  }
  await db.query("DELETE FROM users WHERE id = ANY($1)", [ids]);
  await db.end();
  for (const ref of images) await rm(new URL(`../../var/uploads/${ref}`, import.meta.url), { force: true });
});

test("invalid donations are rejected and publish nothing (AT-02)", async () => {
  const later = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
  const bad = [
    donation({}, { isPreviouslyServed: true }),
    donation({}, { properStorage: false }),
    donation({}, { prepTime: undefined }),
    donation({}, { allergensUnknown: false }),
    donation({ estimatedQuantity: 0 }),
    donation({ pickupWindowEnd: later(-0.5), pickupWindowStart: later(-1) }),
    donation({ pickupWindowStart: later(3), pickupWindowEnd: later(2) }),
    donation({ checklist: undefined }),
  ];
  for (const body of bad) assert.equal((await donor("POST", "/donor/batches", body)).status, 400);
  const count = await db.query("SELECT COUNT(*)::int AS n FROM food_batches WHERE donor_id = $1", [donor.orgId]);
  assert.equal(count.rows[0].n, 0);
});

test("image upload checks file bytes and stays private", async () => {
  const upload = (bytes) => {
    const form = new FormData();
    form.append("image", new Blob([bytes], { type: "image/jpeg" }), "a.jpg");
    return donor("POST", "/donor/batch-images", form);
  };
  assert.equal((await upload("not an image")).status, 400);
  const jpg = await readFile(new URL("../../artifacts/nima/public/images/food-meals.jpg", import.meta.url));
  const ok = await upload(jpg);
  assert.equal(ok.status, 201);
  images.push(ok.data.imageRef);
  assert.equal((await otherDonor("POST", "/donor/batches", donation({ imageRef: ok.data.imageRef }))).status, 400);
  const id = await publish({ imageRef: ok.data.imageRef });
  assert.equal((await near("GET", `/batches/${id}/image`)).status, 200);
  assert.equal((await otherDonor("GET", `/batches/${id}/image`)).status, 404);
  assert.equal((await client()("GET", `/batches/${id}/image`)).status, 401);
  await cancel(id);
});

test("matching: exact type, capacity, area, nearest first (AT-03)", async () => {
  const id = await publish();
  const { data } = await admin("GET", `/admin/batches/${id}/coordination`);
  assert.deepEqual(data.candidates.map((c) => c.charityId), [near.orgId, far.orgId]);
  assert.deepEqual(data.candidates[0].vehicles.map((v) => v.id), [vans.near, vans.near2]);
  assert.ok(data.candidates[0].request.text.includes("يرجى عدم إرسال الفريق قبل تأكيد الحجز"));
  assert.ok(data.candidates[0].request.url.startsWith("https://wa.me/96380"));
  assert.equal(data.assignment, null);
  assert.equal((await reserve(near, id, vans.small)).status, 409);
  assert.equal((await reserve(near, id, vans.car)).status, 409);
  assert.equal((await reserve(near, id, vans.far)).status, 403);
  const detail = await near("GET", `/batches/${id}`);
  assert.equal(detail.data.coordinatorPhone, null);
  const elsewhere = await publish({ address: "مكان بعيد جدا" });
  assert.equal((await reserve(near, elsewhere, vans.near)).status, 409);
  await cancel(id);
  await cancel(elsewhere);
});

test("concurrent booking and vehicle conflicts (AT-04, AT-22)", async () => {
  const id = await publish();
  const results = await Promise.all([reserve(near, id, vans.near), reserve(far, id, vans.far)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  await cancel(id);

  const [a, b] = [await publish(), await publish()];
  const same = await Promise.all([reserve(near, a, vans.near), reserve(near, b, vans.near)]);
  assert.deepEqual(same.map((r) => r.status).sort(), [201, 409]);
  const won = same.find((r) => r.status === 201).data;
  assert.equal(won.claim.source, "charity_app");
  assert.equal(won.coordinatorPhone, "+963900000001");
  const minutes = (new Date(won.claim.expiresAt) - new Date(won.claim.reservedAt)) / 60_000;
  assert.equal(minutes, 20);
  assert.equal((await near("PATCH", `/charity/vehicles/${vans.near}`, { capacity: 10 })).status, 409);
  await cancel(a);
  await cancel(b);
});

test("deadline caps the reservation; expiry reopens the batch (AT-05, AT-09)", async () => {
  const end = new Date(Date.now() + 10 * 60_000).toISOString();
  const id = await publish({ pickupWindowEnd: end });
  const booked = await reserve(near, id, vans.near);
  assert.equal(booked.data.claim.expiresAt, end);
  await db.query(
    "UPDATE claims SET reserved_at = now() - interval '2 minutes', expires_at = now() - interval '1 minute' WHERE id = $1",
    [booked.data.claim.id],
  );
  const after = await donor("GET", `/batches/${id}`);
  assert.equal(after.data.batch.status, "available");
  assert.equal(after.data.claim, null);
  assert.equal((await near("POST", `/charity/claims/${booked.data.claim.id}/release`, { reason: "متأخر", isSafetyRejection: false })).status, 409);
  await db.query("UPDATE food_batches SET pickup_window_start = now() - interval '2 hours', pickup_window_end = now() WHERE id = $1", [id]);
  assert.equal((await reserve(near, id, vans.near)).status, 409);
  assert.equal((await donor("GET", `/batches/${id}`)).data.batch.status, "expired");
});

test("release, cancellation and ownership (AT-14)", async () => {
  const id = await publish();
  const claim = (await reserve(near, id, vans.near)).data.claim.id;
  const release = { reason: "تعطلت المركبة", isSafetyRejection: false };
  assert.equal((await far("POST", `/charity/claims/${claim}/release`, release)).status, 404);
  assert.equal((await far("GET", `/charity/claims/${claim}`)).status, 404);
  assert.equal((await near("POST", `/charity/claims/${claim}/release`, release)).status, 200);
  assert.equal((await reserve(far, id, vans.far)).status, 201);
  assert.equal((await otherDonor("GET", `/batches/${id}`)).status, 404);
  assert.equal((await otherDonor("POST", `/batches/${id}/cancel`, { reason: "ليست لي" })).status, 404);
  assert.equal((await near("POST", `/batches/${id}/cancel`, { reason: "لا يحق لي" })).status, 403);
  assert.equal((await donor("GET", "/admin/batches")).status, 403);
  assert.equal((await donor("POST", `/charity/batches/${id}/reserve`, { vehicleId: vans.near, teamConfirmed: true })).status, 403);
  const cancelled = await cancel(id);
  assert.equal(cancelled.data.batch.status, "cancelled");
  assert.equal(cancelled.data.claim, null);
  assert.equal((await reserve(near, id, vans.near)).status, 409);
});

test("safety rejection blocks booking until an admin review (AT-15)", async () => {
  const id = await publish();
  const claim = (await reserve(near, id, vans.near)).data.claim.id;
  await near("POST", `/charity/claims/${claim}/release`, { reason: "رائحة غير طبيعية", isSafetyRejection: true });
  assert.equal((await reserve(far, id, vans.far)).status, 409);
  assert.equal((await admin("GET", `/admin/batches/${id}/coordination`)).data.candidates.length, 0);
  assert.equal((await donor("POST", `/admin/batches/${id}/clear-hold`, { reason: "تمت المراجعة" })).status, 403);
  assert.equal((await admin("POST", `/admin/batches/${id}/clear-hold`, { reason: "تمت المراجعة" })).status, 200);
  assert.equal((await reserve(far, id, vans.far)).status, 201);
  await cancel(id);
});

test("admin records external acceptance; backup only after 10 minutes (AT-07)", async () => {
  const id = await publish();
  assert.equal((await admin("POST", `/admin/batches/${id}/backup`, { charityId: far.orgId })).status, 409);
  await db.query("UPDATE food_batches SET published_at = now() - interval '11 minutes', pickup_window_start = now() - interval '11 minutes' WHERE id = $1", [id]);
  assert.equal((await admin("POST", `/admin/batches/${id}/backup`, { charityId: far.orgId })).status, 200);
  assert.equal((await reserve(far, id, vans.far)).status, 409);
  const accept = (charityId, vehicleId) =>
    admin("POST", `/admin/batches/${id}/acceptance`, { charityId, vehicleId, source: "admin_phone", teamConfirmed: true });
  assert.equal((await accept(near.orgId, vans.near)).status, 409);
  const ok = await accept(far.orgId, vans.far);
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.claim.source, "admin_phone");
  const { data } = await admin("GET", `/admin/batches/${id}/coordination`);
  assert.ok(data.assignment.url.startsWith("https://wa.me/"));
  await cancel(id);
});
