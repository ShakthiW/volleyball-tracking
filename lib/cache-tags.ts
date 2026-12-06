/** Cache tags for per-club data (a club is the account that owns the teams and matches). Server actions call updateTag() with these after a change. */
export const tags = {
  teams: (userId: string) => `teams:${userId}`,
  matches: (userId: string) => `matches:${userId}`,
  /** who may see a club's data: changes when staff are added, removed or change role */
  staff: (ownerId: string) => `staff:${ownerId}`,
};

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
