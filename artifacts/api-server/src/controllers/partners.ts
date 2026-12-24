import type { RequestHandler } from "express";
import {
  db,
  organizations,
  sponsors,
  sponsorshipAgreements as agreements,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  GetPartnerResponse,
  GetRegisterResponse,
  SavePartnerBody,
  SaveSponsorBody,
  SaveAgreementBody,
} from "@workspace/api-zod";
import { fileOf, withFiles, store } from "../services/media";
import { rows, verifiedPickups } from "../services/queries";
import { parse, httpUrlOrNull } from "../validators/parse";
import { HttpError } from "../lib/http-error";
import { audit } from "../services/audit";
import { APP_TIMEZONE } from "../lib/env";

function link(value: string) {
  const url = httpUrlOrNull(value);
  if (url && url.length > 500) throw new HttpError(400, "الرابط طويل جداً.");
  return url;
}
export const profile: RequestHandler = async (req, res) => {
  const [data] = await rows(
    sql`select id::int,(select donor_type from donor_profiles where user_id=o.user_id) as "donorType",name,coalesce(description,'') as description,coalesce(social_link,'') as link,public_display_consent as consent,is_featured as featured,coalesce(logo_url,'') as "logoUrl",(select coalesce(sum(v.meals),0)::int from ${verifiedPickups} where v.donor_id=o.id) as meals from organizations o where id=${req.user!.organizationId}`,
  );
  res.json(GetPartnerResponse.parse(data));
};
export const saveProfile: RequestHandler = async (req, res) => {
  const body = parse(SavePartnerBody, req.body),
    id = req.user!.organizationId!,
    file = fileOf(req, "logo");
  if (body.description.length > 500)
    throw new HttpError(400, "الحد الأقصى للنبذة 500 حرف.");
  const consent = body.consent === "yes";
  await withFiles(async (files) => {
    const logoUrl = file
      ? await store(file, "logos", files)
      : body.remove === "yes"
        ? null
        : undefined;
    await db.transaction(async (tx) => {
      const [old] = await tx
        .select()
        .from(organizations)
        .where(eq(organizations.id, id))
        .for("update");
      await tx
        .update(organizations)
        .set({
          logoUrl,
          description: body.description.trim() || null,
          socialLink: link(body.link),
          publicDisplayConsent: consent,
          consentedAt: consent ? (old!.consentedAt ?? new Date()) : null,
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, id));
      await audit(
        tx,
        req.user!.id,
        old!.publicDisplayConsent === consent
          ? "partner_updated"
          : consent
            ? "consent_granted"
            : "consent_withdrawn",
        "organization",
        id,
      );
    });
  });
  res.json({ id });
};
export const register: RequestHandler = async (_req, res) => {
  const sponsors = await rows(
    sql`select id::int,name,sponsor_type as kind,coalesce(website_url,'') as link,public_display_consent as consent,is_featured as featured,status='active' as active,coalesce(logo_url,'') as "logoUrl" from sponsors order by id desc`,
  );
  const agreements = await rows(
    sql`select a.id::int,a.sponsor_id::int as "sponsorId",a.start_date::text as start,a.end_date::text as "end",a.budget::text,a.currency,a.fee_per_meal::text as fee,a.status='active' and a.end_date>=(now() at time zone ${APP_TIMEZONE})::date as active,coalesce(sum(f.amount),0)::text as accrued,(a.budget-coalesce(sum(f.amount),0))::text as remaining,coalesce(sum(f.funded_meals),0)::int as meals from sponsorship_agreements a left join batch_funding f on f.agreement_id=a.id group by a.id order by a.id desc`,
  );
  res.json(GetRegisterResponse.parse({ sponsors, agreements }));
};
export const saveSponsor: RequestHandler = async (req, res) => {
  const body = parse(SaveSponsorBody, req.body),
    file = fileOf(req, "logo");
  if (
    !body.name.trim() ||
    body.name.length > 255 ||
    (body.id !== undefined && (!Number.isSafeInteger(+body.id) || +body.id < 1))
  )
    throw new HttpError(400, "بيانات الراعي غير صحيحة.");
  const saved = await withFiles(async (files) => {
    const logoUrl = file
      ? await store(file, "logos", files)
      : body.remove === "yes"
        ? null
        : undefined;
    const values = {
      name: body.name.trim(),
      sponsorType: body.kind,
      websiteUrl: link(body.link),
      publicDisplayConsent: body.consent === "yes",
      isFeatured: body.featured === "yes",
      status: body.active === "yes" ? "active" : "inactive",
      logoUrl,
      updatedAt: new Date(),
    };
    return db.transaction(async (tx) => {
      const [row] = await (
        body.id
          ? tx.update(sponsors).set(values).where(eq(sponsors.id, +body.id))
          : tx.insert(sponsors).values({ ...values, createdAt: new Date() })
      ).returning();
      if (!row) throw new HttpError(404, "الراعي غير موجود.");
      await audit(
        tx,
        req.user!.id,
        "sponsor_saved",
        "sponsor",
        row.id,
        `consent: ${body.consent}, featured: ${body.featured}, active: ${body.active}`,
      );
      return { id: row.id };
    });
  });
  res.json(saved);
};
const date = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  s >= "0001-01-01" &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().startsWith(s);
export const saveAgreement: RequestHandler = async (req, res) => {
  const { id, sponsorId, budget, fee, currency, start, end, active } = parse(
    SaveAgreementBody,
    req.body,
  );
  if (!date(start) || !date(end) || end <= start)
    throw new HttpError(400, "يجب أن يلي تاريخ الانتهاء تاريخ البداية.");
  if (
    !/^[A-Z]{3}$/.test(currency) ||
    !/^\d{1,12}(\.\d{1,4})?$/.test(budget) ||
    !/^\d{1,8}(\.\d{1,4})?$/.test(fee) ||
    !/[1-9]/.test(fee) ||
    !/[1-9]/.test(budget)
  )
    throw new HttpError(
      400,
      "أدخل عملة من ثلاثة أحرف ومبالغ موجبة بأربع منازل عشرية كحد أقصى.",
    );
  const saved = await db.transaction(async (tx) => {
    const [owner] = await tx
      .select()
      .from(sponsors)
      .where(eq(sponsors.id, sponsorId))
      .for("no key update");
    if (!owner) throw new HttpError(404, "الراعي غير موجود.");
    const all = await tx
      .select()
      .from(agreements)
      .where(eq(agreements.sponsorId, sponsorId))
      .for("update");
    const previous = all.find((a) => a.id === id);
    if (id !== undefined && !previous)
      throw new HttpError(404, "الاتفاقية غير موجودة.");
    const today = String(
      (
        await tx.execute(
          sql`select (now() at time zone ${APP_TIMEZONE})::date::text as day`,
        )
      ).rows[0]!.day,
    );
    if (active && end < today)
      throw new HttpError(400, "لا يمكن تفعيل اتفاقية منتهية.");
    if (previous) {
      const bad = await tx.execute(
        sql`select 1 from batch_funding where agreement_id=${id} having sum(amount)>${budget}::numeric or (count(*)>0 and ${currency}::text<>${previous.currency}::text)`,
      );
      if (bad.rows.length)
        throw new HttpError(
          409,
          "لا يمكن تغيير العملة بعد التمويل أو خفض الميزانية دون الرسوم المستحقة.",
        );
    }
    if (active)
      for (const a of all.filter((a) => a.id !== id && a.status === "active")) {
        if (a.endDate >= today)
          throw new HttpError(
            409,
            "أوقف الاتفاقية النشطة أولاً قبل تفعيل بديلتها.",
          );
        await tx
          .update(agreements)
          .set({ status: "expired", updatedAt: new Date() })
          .where(eq(agreements.id, a.id));
      }
    const values = {
      sponsorId,
      budget,
      currency,
      feePerMeal: fee,
      startDate: start,
      endDate: end,
      status: active ? "active" : "expired",
      updatedAt: new Date(),
    };
    const [row] = await (
      id
        ? tx.update(agreements).set(values).where(eq(agreements.id, id))
        : tx.insert(agreements).values({ ...values, createdAt: new Date() })
    ).returning();
    await audit(
      tx,
      req.user!.id,
      "agreement_saved",
      "agreement",
      row!.id,
      values.status,
    );
    return { id: row!.id };
  });
  res.json(saved);
};
