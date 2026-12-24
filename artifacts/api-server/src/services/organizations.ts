import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { charityProfiles, db, donorProfiles, organizations, users } from "@workspace/db";
import { HttpError } from "../lib/http-error";
import { httpUrlOrNull } from "../validators/parse";
import { audit } from "./audit";

const verifier = alias(users, "verifier");

export async function listOrganizations(id?: number) {
  const result = await db
    .select({ org: organizations, user: users, donor: donorProfiles, charity: charityProfiles, verifier: verifier.fullName })
    .from(organizations)
    .innerJoin(users, eq(users.id, organizations.userId))
    .leftJoin(donorProfiles, eq(donorProfiles.userId, users.id))
    .leftJoin(charityProfiles, eq(charityProfiles.userId, users.id))
    .leftJoin(verifier, eq(verifier.id, organizations.verifiedBy))
    .where(id === undefined ? undefined : eq(organizations.id, id))
    .orderBy(organizations.id);
  return result.map(({ org, user, donor, charity, verifier }) => ({
    ...org,
    latitude: Number(org.latitude),
    longitude: Number(org.longitude),
    verifiedByName: verifier,
    contactPerson: donor?.contactPerson ?? charity?.contactPerson ?? "",
    donorType: donor?.donorType ?? null,
    serviceAreas: charity?.serviceAreas ?? null,
    userFullName: user.fullName,
    userEmail: user.email,
    userPhone: user.phone,
    userStatus: user.status,
  }));
}

export async function getOrganization(id: number) {
  const [organization] = await listOrganizations(id);
  if (!organization) throw new HttpError(404, "المنظمة غير موجودة.");
  return organization;
}

interface NewOrganization {
  orgType: "donor" | "charity";
  name: string;
  officialPhone: string;
  address: string;
  latitude: number;
  longitude: number;
  contactPerson: string;
  donorType?: "wedding_hall" | "restaurant" | "caterer";
  serviceAreas?: string;
  userFullName: string;
  userEmail: string;
  userPhone: string;
  password: string;
}

export async function createOrganization(input: NewOrganization, actorId: number) {
  if (input.orgType === "donor" && !input.donorType) throw new HttpError(400, "اختر نوع المتبرع.");
  if (input.orgType === "charity" && !input.serviceAreas?.trim()) throw new HttpError(400, "أدخل مناطق الخدمة.");
  if (Buffer.byteLength(input.password) > 72) throw new HttpError(400, "كلمة المرور طويلة جدًا.");
  const passwordHash = await bcrypt.hash(input.password, 12);
  const now = new Date();

  const id = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        fullName: input.userFullName.trim(),
        email: input.userEmail.trim().toLowerCase(),
        phone: input.userPhone,
        passwordHash,
        role: input.orgType,
        status: "pending",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id });
    const userId = user!.id;
    if (input.orgType === "donor") {
      await tx.insert(donorProfiles).values({ userId, donorType: input.donorType!, contactPerson: input.contactPerson });
    } else {
      await tx.insert(charityProfiles).values({ userId, serviceAreas: input.serviceAreas!, contactPerson: input.contactPerson });
    }
    const [org] = await tx
      .insert(organizations)
      .values({
        userId,
        orgType: input.orgType,
        name: input.name.trim(),
        officialPhone: input.officialPhone,
        address: input.address,
        latitude: String(input.latitude),
        longitude: String(input.longitude),
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: organizations.id });
    await audit(tx, actorId, "organization_created", "organization", org!.id);
    return org!.id;
  });
  return getOrganization(id);
}

interface OrganizationChanges {
  name?: string;
  officialPhone?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  contactPerson?: string;
  donorType?: "wedding_hall" | "restaurant" | "caterer";
  serviceAreas?: string;
  description?: string;
  socialLink?: string;
  isFeatured?: boolean;
}

export async function updateOrganization(id: number, changes: OrganizationChanges, actorId: number) {
  const current = await getOrganization(id);
  const { contactPerson, donorType, serviceAreas, latitude, longitude, description, socialLink, ...rest } = changes;
  if (rest.isFeatured && current.orgType !== "donor") throw new HttpError(400, "بطاقات الشركاء للمتبرعين فقط.");

  await db.transaction(async (tx) => {
    await tx
      .update(organizations)
      .set({
        ...rest,
        ...(latitude !== undefined && { latitude: String(latitude) }),
        ...(longitude !== undefined && { longitude: String(longitude) }),
        ...(description !== undefined && { description: description.trim() || null }),
        ...(socialLink !== undefined && { socialLink: httpUrlOrNull(socialLink) }),
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, id));
    const profile = current.orgType === "donor" ? donorProfiles : charityProfiles;
    const profileChanges =
      current.orgType === "donor"
        ? { ...(contactPerson && { contactPerson }), ...(donorType && { donorType }) }
        : { ...(contactPerson && { contactPerson }), ...(serviceAreas?.trim() && { serviceAreas }) };
    if (Object.keys(profileChanges).length) {
      await tx.update(profile).set(profileChanges).where(eq(profile.userId, current.userId));
    }
    const phoneNote =
      rest.officialPhone && rest.officialPhone !== current.officialPhone ? "official_phone_changed" : undefined;
    await audit(tx, actorId, "organization_updated", "organization", id, phoneNote);
    if (rest.isFeatured !== undefined && rest.isFeatured !== current.isFeatured) {
      await audit(tx, actorId, rest.isFeatured ? "partner_display_enabled" : "partner_display_disabled", "organization", id);
    }
  });
  return getOrganization(id);
}

export async function verifyOrganization(id: number, actorId: number) {
  const current = await getOrganization(id);
  if (!current.isVerified) {
    await db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .update(organizations)
        .set({ isVerified: true, verifiedBy: actorId, verifiedAt: now, updatedAt: now })
        .where(eq(organizations.id, id));
      await audit(tx, actorId, "organization_verified", "organization", id);
    });
  }
  return getOrganization(id);
}

export async function setAccountStatus(
  id: number,
  status: "pending" | "active" | "rejected" | "blocked",
  actorId: number,
) {
  const current = await getOrganization(id);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, current.userId));
    await audit(tx, actorId, `account_${status}`, "organization", id);
  });
  return getOrganization(id);
}
