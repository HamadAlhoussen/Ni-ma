// Drizzle mapping of lib/db/migrations (introspected). The SQL files are the
// source of truth: change the schema with a new migration, never drizzle push.
import { pgTable, text, timestamp, unique, bigserial, varchar, foreignKey, bigint, check, integer, numeric, boolean, uniqueIndex, date, char, index, json, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const acceptanceSource = pgEnum("acceptance_source", ['charity_app', 'admin_phone', 'admin_whatsapp'])
export const batchStatus = pgEnum("batch_status", ['available', 'reserved', 'collected', 'expired', 'fallback', 'cancelled'])
export const claimStatus = pgEnum("claim_status", ['reserved', 'collected', 'cancelled', 'expired'])
export const donorType = pgEnum("donor_type", ['wedding_hall', 'restaurant', 'caterer'])
export const foodType = pgEnum("food_type", ['packaged', 'dry', 'bakery', 'cooked'])
export const notificationType = pgEnum("notification_type", ['new_batch', 'batch_update', 'reminder', 'expired'])
export const orgType = pgEnum("org_type", ['donor', 'charity'])
export const photoType = pgEnum("photo_type", ['pickup', 'delivery'])
export const sponsorType = pgEnum("sponsor_type", ['company', 'ngo'])
export const transportType = pgEnum("transport_type", ['bicycle', 'car', 'van', 'refrigerated'])
export const userRole = pgEnum("user_role", ['donor', 'charity', 'admin'])
export const userStatus = pgEnum("user_status", ['pending', 'active', 'rejected', 'blocked'])



export const users = pgTable("users", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	fullName: varchar("full_name", { length: 255 }).notNull(),
	phone: varchar({ length: 255 }).notNull(),
	email: varchar({ length: 255 }).notNull(),
	passwordHash: varchar("password_hash", { length: 255 }).notNull(),
	role: userRole().notNull(),
	status: userStatus().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	unique("users_phone_key").on(table.phone),
	unique("users_email_key").on(table.email),
]);

export const donorProfiles = pgTable("donor_profiles", {
	userId: bigint("user_id", { mode: "number" }).primaryKey().notNull(),
	donorType: donorType("donor_type").notNull(),
	contactPerson: varchar("contact_person", { length: 255 }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "donor_profiles_user_id_fkey"
		}),
]);

export const charityProfiles = pgTable("charity_profiles", {
	userId: bigint("user_id", { mode: "number" }).primaryKey().notNull(),
	serviceAreas: varchar("service_areas", { length: 255 }).notNull(),
	contactPerson: varchar("contact_person", { length: 255 }).notNull(),
	neededMeals: integer("needed_meals"),
	neededFoodTypes: text("needed_food_types"),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "charity_profiles_user_id_fkey"
		}),
	check("charity_profiles_needed_meals_check", sql`needed_meals > 0`),
]);

export const adminProfiles = pgTable("admin_profiles", {
	userId: bigint("user_id", { mode: "number" }).primaryKey().notNull(),
	position: varchar({ length: 255 }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "admin_profiles_user_id_fkey"
		}),
]);

export const auditLogs = pgTable("audit_logs", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	userId: bigint("user_id", { mode: "number" }),
	action: varchar({ length: 255 }).notNull(),
	entityType: varchar("entity_type", { length: 255 }).notNull(),
	entityId: bigint("entity_id", { mode: "number" }).notNull(),
	details: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "audit_logs_user_id_fkey"
		}),
]);

export const organizations = pgTable("organizations", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	userId: bigint("user_id", { mode: "number" }).notNull(),
	orgType: orgType("org_type").notNull(),
	name: varchar({ length: 255 }).notNull(),
	officialPhone: varchar("official_phone", { length: 255 }).notNull(),
	address: text().notNull(),
	latitude: numeric({ precision: 10, scale:  7 }).notNull(),
	longitude: numeric({ precision: 10, scale:  7 }).notNull(),
	isVerified: boolean("is_verified").default(false).notNull(),
	verifiedBy: bigint("verified_by", { mode: "number" }),
	verifiedAt: timestamp("verified_at", { withTimezone: true, mode: 'date' }),
	logoUrl: varchar("logo_url", { length: 500 }),
	description: text(),
	socialLink: varchar("social_link", { length: 500 }),
	isFeatured: boolean("is_featured").default(false).notNull(),
	publicDisplayConsent: boolean("public_display_consent").default(false).notNull(),
	consentedAt: timestamp("consented_at", { withTimezone: true, mode: 'date' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "organizations_user_id_fkey"
		}),
	foreignKey({
			columns: [table.verifiedBy],
			foreignColumns: [users.id],
			name: "organizations_verified_by_fkey"
		}),
	unique("organizations_user_id_key").on(table.userId),
]);

export const vehicles = pgTable("vehicles", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	organizationId: bigint("organization_id", { mode: "number" }).notNull(),
	transportType: transportType("transport_type").notNull(),
	capacity: integer().notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	isAvailable: boolean("is_available").default(true).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.organizationId],
			foreignColumns: [organizations.id],
			name: "vehicles_organization_id_fkey"
		}),
	check("vehicles_capacity_check", sql`capacity > 0`),
]);

export const notifications = pgTable("notifications", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	userId: bigint("user_id", { mode: "number" }).notNull(),
	batchId: bigint("batch_id", { mode: "number" }),
	type: notificationType().notNull(),
	title: varchar({ length: 255 }).notNull(),
	message: text().notNull(),
	isRead: boolean("is_read").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [foodBatches.id],
			name: "notifications_batch_id_fkey"
		}),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [users.id],
			name: "notifications_user_id_fkey"
		}),
]);

export const foodBatches = pgTable("food_batches", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	donorId: bigint("donor_id", { mode: "number" }).notNull(),
	expectedSurplusId: bigint("expected_surplus_id", { mode: "number" }),
	title: varchar({ length: 255 }).notNull(),
	description: text(),
	imageUrl: varchar("image_url", { length: 500 }),
	foodType: foodType("food_type").notNull(),
	estimatedQuantity: integer("estimated_quantity").notNull(),
	pickupWindowStart: timestamp("pickup_window_start", { withTimezone: true, mode: 'date' }).notNull(),
	pickupWindowEnd: timestamp("pickup_window_end", { withTimezone: true, mode: 'date' }).notNull(),
	requiredTransport: transportType("required_transport").notNull(),
	status: batchStatus().notNull(),
	isSafetyHold: boolean("is_safety_hold").default(false).notNull(),
	safetyHoldReason: text("safety_hold_reason"),
	locationAddress: text("location_address").notNull(),
	latitude: numeric({ precision: 10, scale:  7 }).notNull(),
	longitude: numeric({ precision: 10, scale:  7 }).notNull(),
	coordinatorPhone: varchar("coordinator_phone", { length: 255 }).notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'date' }).notNull(),
	cancelReason: text("cancel_reason"),
	cancelledBy: bigint("cancelled_by", { mode: "number" }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.cancelledBy],
			foreignColumns: [users.id],
			name: "food_batches_cancelled_by_fkey"
		}),
	foreignKey({
			columns: [table.donorId],
			foreignColumns: [organizations.id],
			name: "food_batches_donor_id_fkey"
		}),
	foreignKey({
			columns: [table.expectedSurplusId],
			foreignColumns: [expectedSurpluses.id],
			name: "food_batches_expected_surplus_id_fkey"
		}),
	check("food_batches_check", sql`(estimated_quantity > 0) AND (pickup_window_end > pickup_window_start)`),
]);

export const expectedSurpluses = pgTable("expected_surpluses", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	donorId: bigint("donor_id", { mode: "number" }).notNull(),
	eventDatetime: timestamp("event_datetime", { withTimezone: true, mode: 'date' }).notNull(),
	estimatedQuantity: integer("estimated_quantity"),
	notes: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.donorId],
			foreignColumns: [organizations.id],
			name: "expected_surpluses_donor_id_fkey"
		}),
	check("expected_surpluses_estimated_quantity_check", sql`estimated_quantity > 0`),
]);

export const foodSafetyChecklists = pgTable("food_safety_checklists", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	batchId: bigint("batch_id", { mode: "number" }).notNull(),
	isUnopened: boolean("is_unopened").notNull(),
	properStorage: boolean("proper_storage").notNull(),
	withinSafeTime: boolean("within_safe_time").notNull(),
	prepTime: timestamp("prep_time", { withTimezone: true, mode: 'date' }),
	allergens: text(),
	allergensUnknown: boolean("allergens_unknown").notNull(),
	storageMethod: varchar("storage_method", { length: 255 }).notNull(),
	packagingCondition: varchar("packaging_condition", { length: 255 }).notNull(),
	isPreviouslyServed: boolean("is_previously_served").notNull(),
	confirmedBy: bigint("confirmed_by", { mode: "number" }).notNull(),
	confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [foodBatches.id],
			name: "food_safety_checklists_batch_id_fkey"
		}),
	foreignKey({
			columns: [table.confirmedBy],
			foreignColumns: [users.id],
			name: "food_safety_checklists_confirmed_by_fkey"
		}),
	unique("food_safety_checklists_batch_id_key").on(table.batchId),
]);

export const claims = pgTable("claims", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	batchId: bigint("batch_id", { mode: "number" }).notNull(),
	charityId: bigint("charity_id", { mode: "number" }).notNull(),
	vehicleId: bigint("vehicle_id", { mode: "number" }).notNull(),
	status: claimStatus().notNull(),
	acceptanceSource: acceptanceSource("acceptance_source").notNull(),
	acceptedBy: bigint("accepted_by", { mode: "number" }).notNull(),
	releaseReason: text("release_reason"),
	reservedAt: timestamp("reserved_at", { withTimezone: true, mode: 'date' }).notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	releasedAt: timestamp("released_at", { withTimezone: true, mode: 'date' }),
	collectedAt: timestamp("collected_at", { withTimezone: true, mode: 'date' }),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	uniqueIndex("one_active_batch").using("btree", table.batchId.asc().nullsLast().op("int8_ops")).where(sql`(status = 'reserved'::claim_status)`),
	uniqueIndex("one_active_vehicle").using("btree", table.vehicleId.asc().nullsLast().op("int8_ops")).where(sql`(status = 'reserved'::claim_status)`),
	uniqueIndex("one_collection_per_batch").using("btree", table.batchId.asc().nullsLast().op("int8_ops")).where(sql`(status = 'collected'::claim_status)`),
	foreignKey({
			columns: [table.acceptedBy],
			foreignColumns: [users.id],
			name: "claims_accepted_by_fkey"
		}),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [foodBatches.id],
			name: "claims_batch_id_fkey"
		}),
	foreignKey({
			columns: [table.charityId],
			foreignColumns: [organizations.id],
			name: "claims_charity_id_fkey"
		}),
	foreignKey({
			columns: [table.vehicleId],
			foreignColumns: [vehicles.id],
			name: "claims_vehicle_id_fkey"
		}),
	check("claims_check", sql`expires_at > reserved_at`),
]);

export const handovers = pgTable("handovers", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	claimId: bigint("claim_id", { mode: "number" }).notNull(),
	receivedMealCount: integer("received_meal_count").notNull(),
	varianceReason: text("variance_reason"),
	notes: text(),
	handoverTime: timestamp("handover_time", { withTimezone: true, mode: 'date' }).notNull(),
	confirmedBy: bigint("confirmed_by", { mode: "number" }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.claimId],
			foreignColumns: [claims.id],
			name: "handovers_claim_id_fkey"
		}),
	foreignKey({
			columns: [table.confirmedBy],
			foreignColumns: [users.id],
			name: "handovers_confirmed_by_fkey"
		}),
	unique("handovers_claim_id_key").on(table.claimId),
	check("handovers_received_meal_count_check", sql`received_meal_count > 0`),
]);

export const handoverPhotos = pgTable("handover_photos", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	handoverId: bigint("handover_id", { mode: "number" }).notNull(),
	photoType: photoType("photo_type").notNull(),
	photoUrl: varchar("photo_url", { length: 500 }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.handoverId],
			foreignColumns: [handovers.id],
			name: "handover_photos_handover_id_fkey"
		}),
]);

export const sponsors = pgTable("sponsors", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	name: varchar({ length: 255 }).notNull(),
	sponsorType: sponsorType("sponsor_type").notNull(),
	logoUrl: varchar("logo_url", { length: 500 }),
	websiteUrl: varchar("website_url", { length: 500 }),
	isFeatured: boolean("is_featured").default(false).notNull(),
	publicDisplayConsent: boolean("public_display_consent").default(false).notNull(),
	status: varchar({ length: 255 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
});

export const sponsorshipAgreements = pgTable("sponsorship_agreements", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	sponsorId: bigint("sponsor_id", { mode: "number" }).notNull(),
	startDate: date("start_date").notNull(),
	endDate: date("end_date").notNull(),
	budget: numeric({ precision: 16, scale:  4 }).notNull(),
	currency: char({ length: 3 }).notNull(),
	feePerMeal: numeric("fee_per_meal", { precision: 12, scale:  4 }).notNull(),
	status: varchar({ length: 255 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	uniqueIndex("one_active_agreement").using("btree", table.sponsorId.asc().nullsLast().op("int8_ops")).where(sql`((status)::text = 'active'::text)`),
	foreignKey({
			columns: [table.sponsorId],
			foreignColumns: [sponsors.id],
			name: "sponsorship_agreements_sponsor_id_fkey"
		}),
	check("sponsorship_agreements_check", sql`(budget > (0)::numeric) AND (fee_per_meal > (0)::numeric) AND (end_date > start_date)`),
]);

export const batchFunding = pgTable("batch_funding", {
	id: bigserial({ mode: "number" }).primaryKey().notNull(),
	batchId: bigint("batch_id", { mode: "number" }).notNull(),
	agreementId: bigint("agreement_id", { mode: "number" }).notNull(),
	fundedMeals: integer("funded_meals").notNull(),
	feePerMealSnapshot: numeric("fee_per_meal_snapshot", { precision: 12, scale:  4 }).notNull(),
	amount: numeric({ precision: 16, scale:  4 }).notNull(),
	currency: char({ length: 3 }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.agreementId],
			foreignColumns: [sponsorshipAgreements.id],
			name: "batch_funding_agreement_id_fkey"
		}),
	foreignKey({
			columns: [table.batchId],
			foreignColumns: [foodBatches.id],
			name: "batch_funding_batch_id_fkey"
		}),
	unique("batch_funding_batch_id_key").on(table.batchId),
	check("batch_funding_check", sql`(funded_meals > 0) AND (fee_per_meal_snapshot > (0)::numeric) AND (amount = ((funded_meals)::numeric * fee_per_meal_snapshot))`),
]);

