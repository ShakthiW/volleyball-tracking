/** Cache tags for per-user data. Server actions call updateTag() with these after a change. */
export const tags = {
  teams: (userId: string) => `teams:${userId}`,
  matches: (userId: string) => `matches:${userId}`,
};

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
