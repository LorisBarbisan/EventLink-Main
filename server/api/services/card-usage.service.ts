import { sql } from "drizzle-orm";
import { ukDate } from "@shared/job-dates";
import { db } from "../config/db";
import {
  cardCustomisation,
  summariseCardUsage,
  type CardUsageResponse,
  type CardUsageRow,
} from "@shared/card-usage";

/**
 * Card usage for the admin dashboard: which freelancers have customised their
 * digital business card. Reads only the card settings on their profile (theme,
 * dark mode, link name, and whether a card phone/email is set — never the
 * values themselves). Real freelancers only: no deleted or demo accounts.
 */
export async function cardUsage(): Promise<CardUsageResponse> {
  const raw = (await db.execute(sql`
    SELECT DISTINCT ON (u.id)
           u.id AS user_id,
           u.created_at AS signed_up,
           COALESCE(
             NULLIF(TRIM(CONCAT_WS(' ', u.first_name,  u.last_name)),  ''),
             NULLIF(TRIM(CONCAT_WS(' ', fp.first_name, fp.last_name)), '')
           ) AS name,
           fp.profile_theme,
           fp.card_dark_mode,
           fp.custom_slug,
           fp.phone,
           fp.contact_email,
           fp.updated_at AS profile_updated
    FROM users u
    JOIN freelancer_profiles fp ON fp.user_id = u.id
    WHERE u.role = 'freelancer'
      AND u.deleted_at IS NULL
      AND NOT fp.is_demo
    ORDER BY u.id, fp.id
  `)) as unknown as { rows?: Record<string, unknown>[] } | Record<string, unknown>[];
  const list = (Array.isArray(raw) ? raw : (raw.rows ?? [])) as Array<Record<string, any>>;

  // The UK calendar day, not the UTC one
  const day = (v: unknown) => (v ? ukDate(v as string) : null);
  const rows: CardUsageRow[] = list.map((r) => {
    const c = cardCustomisation({
      profile_theme: r.profile_theme,
      card_dark_mode: r.card_dark_mode,
      custom_slug: r.custom_slug,
      phone: r.phone,
      contact_email: r.contact_email,
    });
    return {
      user_id: Number(r.user_id),
      name: (r.name as string | null) ?? `User ${r.user_id}`,
      signed_up: day(r.signed_up) ?? "",
      card_path: `/card/${r.user_id}`,
      features: c.features,
      customised: c.customised,
      card_contact: c.card_contact,
      profile_updated: day(r.profile_updated),
    };
  });

  return { ...summariseCardUsage(rows), rows };
}
