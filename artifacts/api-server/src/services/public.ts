import { sql } from "drizzle-orm";
import { APP_TIMEZONE } from "../lib/env";
import { rows, verifiedPickups } from "./queries";

export async function landing() {
  const [stats] = await rows<{ verifiedMeals: number; verifiedPickups: number; participatingCharities: number }>(sql`
    SELECT COALESCE(SUM(v.meals), 0)::int AS "verifiedMeals", COUNT(*)::int AS "verifiedPickups",
      (SELECT COUNT(*)::int FROM organizations o JOIN users u ON u.id = o.user_id
        WHERE o.org_type = 'charity' AND o.is_verified AND u.status = 'active') AS "participatingCharities"
    FROM ${verifiedPickups}`);

  // FR-33: active account, verified donor, current consent and admin approval.
  const partners = await rows(sql`
    SELECT o.id::int, o.name, p.donor_type AS "donorType", o.logo_url AS "logoUrl", o.description,
      o.social_link AS link,
      COALESCE((SELECT SUM(v.meals) FROM ${verifiedPickups} WHERE v.donor_id = o.id), 0)::int AS "verifiedMeals"
    FROM organizations o
    JOIN users u ON u.id = o.user_id
    JOIN donor_profiles p ON p.user_id = u.id
    WHERE o.org_type = 'donor' AND u.role = 'donor' AND u.status = 'active' AND o.is_verified
      AND o.public_display_consent AND o.consented_at IS NOT NULL AND o.is_featured
    ORDER BY o.name`);

  // FR-35: approved, consenting sponsors during an active, in-period agreement.
  const sponsors = await rows(sql`
    SELECT s.id::int, s.name, s.logo_url AS "logoUrl", s.website_url AS "websiteUrl"
    FROM sponsors s
    WHERE s.status = 'active' AND s.public_display_consent AND s.is_featured
      AND EXISTS (SELECT 1 FROM sponsorship_agreements a WHERE a.sponsor_id = s.id AND a.status = 'active'
        AND (now() AT TIME ZONE ${APP_TIMEZONE})::date BETWEEN a.start_date AND a.end_date)
    ORDER BY s.name`);

  return { ...stats!, partners, sponsors };
}
