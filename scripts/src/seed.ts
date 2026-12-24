// Fictional demonstration data. Development only; safe to run repeatedly.
// A second run only refreshes the deadlines of the open demo batches.
import { randomBytes } from "node:crypto";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcrypt";
import pg from "pg";

if (process.env.NODE_ENV === "production" || process.env.DEMO_SEED !== "true") {
  throw new Error("Demo seeding is disabled: set DEMO_SEED=true in development only.");
}

const root = path.resolve(import.meta.dirname, "../..");
const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || "var/uploads");
const TZ = process.env.APP_TIMEZONE || "Asia/Damascus";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset);

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

async function insert(table: string, row: Record<string, unknown>): Promise<number> {
  const keys = Object.keys(row);
  const idColumn = table.endsWith("_profiles") ? "user_id" : "id";
  const result = await db.query(
    `INSERT INTO ${table} (${keys.join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")}) RETURNING ${idColumn} AS id`,
    Object.values(row),
  );
  return Number(result.rows[0].id);
}

const donors = [
  { name: "مطعم الياسمين", type: "restaurant", lat: 33.4861, lon: 36.3452, address: "جرمانا، شارع الروضة", show: true, featured: true, about: "مطبخ شامي يشارك فائض يومه مع الجمعيات القريبة." },
  { name: "مطعم الزيتونة", type: "restaurant", lat: 33.5138, lon: 36.2765, address: "دمشق، المزرعة", show: true, featured: true, about: "وجبات ومخبوزات طازجة محفوظة بعناية." },
  { name: "مطعم بيت الشام", type: "restaurant", lat: 33.5102, lon: 36.3067, address: "دمشق، باب توما", show: true, featured: false, about: null },
  { name: "صالة الأندلس", type: "wedding_hall", lat: 33.4925, lon: 36.3391, address: "جرمانا، طريق المطار", show: true, featured: true, about: "صالة أفراح توثّق فائض ضيافتها." },
  { name: "صالة النخيل", type: "wedding_hall", lat: 33.4787, lon: 36.3514, address: "جرمانا، دوار الرئيس", show: false, featured: false, about: null },
] as const;

const charities = [
  { name: "جمعية الأمل", lat: 33.4889, lon: 36.3478, address: "جرمانا، حي النهضة", vehicles: [["van", 150], ["car", 60]] },
  { name: "جمعية الخير", lat: 33.4951, lon: 36.3302, address: "جرمانا، حي البعث", vehicles: [["van", 200], ["refrigerated", 180], ["bicycle", 20]] },
  { name: "جمعية العطاء", lat: 33.5081, lon: 36.3125, address: "دمشق، القصاع", vehicles: [["car", 80], ["refrigerated", 120]] },
  { name: "جمعية الرحمة", lat: 33.5216, lon: 36.2933, address: "دمشق، ركن الدين", vehicles: [["van", 100], ["car", 50], ["car", 40]] },
] as const;

type Status = "available" | "reserved" | "collected" | "expired" | "fallback" | "cancelled";
interface Batch {
  title: string; donor: number; food: string; qty: number; transport: string; status: Status;
  image: string; charity?: number; daysAgo?: number; received?: number; funded?: boolean;
}

const batches: Batch[] = [
  { title: "وجبات أرز ودجاج مغلفة", donor: 0, food: "cooked", qty: 50, transport: "van", status: "available", image: "food-meals" },
  { title: "معجنات ومخبوزات اليوم", donor: 1, food: "bakery", qty: 35, transport: "car", status: "available", image: "food-bakery" },
  { title: "ضيافة حفل في حافظات حرارية", donor: 3, food: "cooked", qty: 120, transport: "refrigerated", status: "available", image: "food-banquet" },
  { title: "مواد جافة معبأة", donor: 2, food: "dry", qty: 40, transport: "car", status: "available", image: "food-meals" },
  { title: "علب طعام مغلقة", donor: 4, food: "packaged", qty: 60, transport: "van", status: "reserved", image: "food-meals", charity: 0 },
  { title: "خبز وفطائر طازجة", donor: 1, food: "bakery", qty: 45, transport: "car", status: "reserved", image: "food-bakery", charity: 2 },
  { title: "وجبات غداء لم تُقدَّم", donor: 0, food: "cooked", qty: 50, transport: "van", status: "collected", image: "food-meals", charity: 0, daysAgo: 1, received: 47, funded: true },
  { title: "صواني أرز من حفل زفاف", donor: 3, food: "cooked", qty: 130, transport: "refrigerated", status: "collected", image: "food-banquet", charity: 1, daysAgo: 2, received: 130, funded: true },
  { title: "معجنات مسائية", donor: 1, food: "bakery", qty: 30, transport: "car", status: "collected", image: "food-bakery", charity: 2, daysAgo: 3, received: 30, funded: true },
  { title: "عبوات عصير ومعلبات", donor: 4, food: "packaged", qty: 70, transport: "van", status: "collected", image: "food-meals", charity: 3, daysAgo: 4, received: 70, funded: true },
  { title: "بقوليات معبأة", donor: 2, food: "dry", qty: 40, transport: "car", status: "collected", image: "food-meals", charity: 0, daysAgo: 5, received: 40, funded: true },
  { title: "ضيافة مؤتمر مغلفة", donor: 0, food: "cooked", qty: 90, transport: "van", status: "collected", image: "food-banquet", charity: 1, daysAgo: 6, received: 90, funded: false },
  { title: "حلويات حفل خطوبة", donor: 3, food: "bakery", qty: 45, transport: "car", status: "expired", image: "food-bakery", charity: 3, daysAgo: 3 },
  { title: "وجبات عشاء للاستلام الاحتياطي", donor: 2, food: "cooked", qty: 45, transport: "car", status: "fallback", image: "food-meals" },
  { title: "سندويشات ملغاة من المتبرع", donor: 4, food: "packaged", qty: 25, transport: "car", status: "cancelled", image: "food-bakery", charity: 2, daysAgo: 2 },
];

// Deadlines of open batches are always relative to the current server time.
const windowEnd = (index: number) => at((5 + (index % 4)) * HOUR);

await db.query("BEGIN");
try {
  const existing = await db.query("SELECT id FROM users WHERE email = 'admin@nima.test'");
  if (existing.rowCount) {
    for (const [i, b] of batches.entries()) {
      if (!["available", "reserved", "fallback"].includes(b.status)) continue;
      // Never touches a collected, cancelled or held batch.
      const updated = await db.query(
        `UPDATE food_batches SET pickup_window_start = $1, pickup_window_end = $2, status = $3, updated_at = now()
         WHERE title = $4 AND NOT is_safety_hold AND status IN ('available','reserved','fallback','expired')
         RETURNING id`,
        [at(-HOUR), windowEnd(i), b.status === "reserved" ? "available" : b.status, b.title],
      );
      if (!updated.rowCount || b.status !== "reserved") continue;
      const batchId = updated.rows[0].id;
      // Closed claims are never reactivated: extend a live one or add a new one.
      const live = await db.query(
        "UPDATE claims SET expires_at = now() + interval '20 minutes', reserved_at = now(), updated_at = now() WHERE batch_id = $1 AND status = 'reserved' RETURNING id",
        [batchId],
      );
      if (!live.rowCount) {
        await db.query(
          `INSERT INTO claims (batch_id, charity_id, vehicle_id, status, acceptance_source, accepted_by, reserved_at, expires_at, updated_at)
           SELECT c.batch_id, c.charity_id, c.vehicle_id, 'reserved', 'charity_app', c.accepted_by, now(), now() + interval '20 minutes', now()
           FROM claims c WHERE c.batch_id = $1
             AND NOT EXISTS (SELECT 1 FROM claims x WHERE x.vehicle_id = c.vehicle_id AND x.status = 'reserved')
           ORDER BY c.id DESC LIMIT 1`,
          [batchId],
        );
      }
      await db.query(
        "UPDATE food_batches SET status = 'reserved' WHERE id = $1 AND EXISTS (SELECT 1 FROM claims WHERE batch_id = $1 AND status = 'reserved')",
        [batchId],
      );
    }
    await db.query("COMMIT");
    console.log("Demo data already present: refreshed the open donation deadlines.");
  } else {
    const password = process.env.DEMO_PASSWORD || randomBytes(12).toString("base64url");
    if (password.length < 10) throw new Error("DEMO_PASSWORD must be at least 10 characters.");
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    let phone = 0;
    const nextPhone = () => `+9639900${String(++phone).padStart(5, "0")}`;
    const logins: string[] = [];

    const addUser = async (email: string, fullName: string, role: string) => {
      logins.push(`${role.padEnd(8)} ${email.padEnd(22)} ${fullName}`);
      return insert("users", { full_name: fullName, phone: nextPhone(), email, password_hash: passwordHash, role, status: "active", created_at: now, updated_at: now });
    };

    const adminId = await addUser("admin@nima.test", "مشرف نِعمة", "admin");
    await insert("admin_profiles", { user_id: adminId, position: "منسق المنصة" });
    const audit = (userId: number | null, action: string, type: string, id: number, when = now) =>
      insert("audit_logs", { user_id: userId, action, entity_type: type, entity_id: id, created_at: when });

    const addOrg = async (userId: number, type: string, o: { name: string; lat: number; lon: number; address: string }, extra: Record<string, unknown> = {}) => {
      const id = await insert("organizations", {
        user_id: userId, org_type: type, name: o.name, official_phone: nextPhone(), address: o.address,
        latitude: o.lat, longitude: o.lon, is_verified: true, verified_by: adminId, verified_at: now,
        created_at: now, updated_at: now, ...extra,
      });
      await audit(adminId, "organization_verified", "organization", id, at(-8 * DAY));
      return id;
    };

    const donorOrgs: { id: number; userId: number }[] = [];
    for (const [i, d] of donors.entries()) {
      const userId = await addUser(`donor${i + 1}@nima.test`, `مسؤول ${d.name}`, "donor");
      await insert("donor_profiles", { user_id: userId, donor_type: d.type, contact_person: `مسؤول ${d.name}` });
      const id = await addOrg(userId, "donor", d, {
        description: d.about, public_display_consent: d.show, consented_at: d.show ? now : null, is_featured: d.featured,
      });
      donorOrgs.push({ id, userId });
    }

    const charityOrgs: { id: number; userId: number; vehicles: { id: number; type: string; capacity: number }[] }[] = [];
    for (const [i, c] of charities.entries()) {
      const userId = await addUser(`charity${i + 1}@nima.test`, `منسق ${c.name}`, "charity");
      await insert("charity_profiles", { user_id: userId, service_areas: "جرمانا ودمشق", contact_person: `منسق ${c.name}` });
      const id = await addOrg(userId, "charity", c);
      const vehicles = [];
      for (const [type, capacity] of c.vehicles) {
        vehicles.push({ id: await insert("vehicles", { organization_id: id, transport_type: type, capacity }), type: type as string, capacity: capacity as number });
      }
      charityOrgs.push({ id, userId, vehicles });
    }

    const sponsorIds = [];
    for (const [name, type, shown] of [["شركة المدى للتقنية", "company", true], ["مؤسسة غصن للتنمية", "ngo", true], ["شركة الفيحاء للتجارة", "company", false]] as const) {
      sponsorIds.push(await insert("sponsors", { name, sponsor_type: type, public_display_consent: shown, is_featured: shown, status: "active", created_at: now, updated_at: now }));
    }
    const today = (await db.query("SELECT (now() AT TIME ZONE $1)::date::text AS d", [TZ])).rows[0].d as string;
    const shift = (days: number) => new Date(Date.parse(today) + days * DAY).toISOString().slice(0, 10);
    const agreement = async (sponsor: number, start: number, end: number, budget: number, status: string) =>
      insert("sponsorship_agreements", { sponsor_id: sponsor, start_date: shift(start), end_date: shift(end), budget, currency: "USD", fee_per_meal: "0.2000", status, created_at: now, updated_at: now });
    const activeAgreement = await agreement(sponsorIds[0]!, -30, 180, 500, "active");
    await agreement(sponsorIds[1]!, -200, -20, 200, "expired");

    await mkdir(path.join(uploadDir, "evidence"), { recursive: true });

    for (const [i, b] of batches.entries()) {
      const donor = donorOrgs[b.donor]!;
      const open = ["available", "reserved", "fallback"].includes(b.status);
      // Historical rows are dated in the past; handover happens 45 minutes after publication.
      const published = open ? at(-(8 + i * 3) * 60_000) : at(-(b.daysAgo ?? 1) * DAY);
      const end = open ? windowEnd(i) : new Date(published.getTime() + 3 * HOUR);
      const place = donors[b.donor]!;
      const batchId = await insert("food_batches", {
        donor_id: donor.id, title: b.title, image_url: `images/${b.image}.jpg`, food_type: b.food,
        estimated_quantity: b.qty, pickup_window_start: open ? at(-HOUR) : published, pickup_window_end: end,
        required_transport: b.transport, status: b.status, location_address: place.address,
        latitude: place.lat, longitude: place.lon, coordinator_phone: nextPhone(), published_at: published,
        cancel_reason: b.status === "cancelled" ? "تغيّر موعد الفعالية" : null,
        cancelled_by: b.status === "cancelled" ? donor.userId : null, created_at: published, updated_at: now,
      });
      await insert("food_safety_checklists", {
        batch_id: batchId, is_unopened: true, proper_storage: true, within_safe_time: true,
        prep_time: b.food === "cooked" ? new Date(published.getTime() - HOUR) : null,
        allergens_unknown: true, storage_method: "تبريد", packaging_condition: "مغلف وسليم",
        is_previously_served: false, confirmed_by: donor.userId, confirmed_at: published,
      });
      await audit(donor.userId, "batch_published", "food_batch", batchId, published);

      if (b.charity === undefined) continue;
      const charity = charityOrgs[b.charity]!;
      const vehicle = charity.vehicles.find((v) => v.type === b.transport && v.capacity >= b.qty);
      if (!vehicle) throw new Error(`No demo vehicle fits: ${b.title}`);
      const reserved = open ? at(-60_000) : new Date(published.getTime() + (8 + i) * 60_000);
      const expires = new Date(reserved.getTime() + 20 * 60_000);
      const status = b.status === "reserved" ? "reserved" : b.status === "collected" ? "collected" : b.status === "expired" ? "expired" : "cancelled";
      const handoverTime = new Date(reserved.getTime() + 15 * 60_000);
      const claimId = await insert("claims", {
        batch_id: batchId, charity_id: charity.id, vehicle_id: vehicle.id, status, acceptance_source: "charity_app",
        accepted_by: charity.userId, reserved_at: reserved, expires_at: expires,
        released_at: status === "expired" || status === "cancelled" ? expires : null,
        collected_at: status === "collected" ? handoverTime : null, updated_at: now,
      });
      if (status !== "collected") continue;
      const handoverId = await insert("handovers", {
        claim_id: claimId, received_meal_count: b.received, variance_reason: b.received === b.qty ? null : "بعض العبوات غير صالحة للنقل",
        handover_time: handoverTime, confirmed_by: charity.userId, created_at: handoverTime, updated_at: handoverTime,
      });
      const evidence = `evidence/demo-${handoverId}.jpg`;
      await copyFile(path.join(root, `artifacts/nima/public/images/${b.image}.jpg`), path.join(uploadDir, evidence));
      await insert("handover_photos", { handover_id: handoverId, photo_type: "pickup", photo_url: evidence });
      await audit(charity.userId, "batch_collected", "food_batch", batchId, handoverTime);
      if (b.funded) {
        await db.query(
          `INSERT INTO batch_funding (batch_id, agreement_id, funded_meals, fee_per_meal_snapshot, amount, currency, created_at)
           VALUES ($1, $2, $3::int, 0.2000, $3::int * 0.2000, 'USD', $4)`,
          [batchId, activeAgreement, b.received, handoverTime],
        );
      }
    }

    for (const org of [...donorOrgs, ...charityOrgs]) {
      await insert("notifications", { user_id: org.userId, type: "batch_update", title: "مرحبًا بكم في نِعمة", message: "تم التحقق من منظمتكم وتفعيل حسابكم.", created_at: now });
    }
    await insert("notifications", { user_id: adminId, type: "new_batch", title: "دفعات بانتظار التنسيق", message: "توجد دفعات متاحة تحتاج إلى متابعة الجمعيات.", created_at: now });

    await db.query("COMMIT");

    await mkdir(path.join(root, "var"), { recursive: true });
    await writeFile(
      path.join(root, "var/demo-accounts.txt"),
      `Ni'ma development demo accounts (private, not committed)\nPassword for all accounts: ${password}\n\n${logins.join("\n")}\n`,
      { mode: 0o600 },
    );
    console.log("Demo data created. Login details are in var/demo-accounts.txt");
  }
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
