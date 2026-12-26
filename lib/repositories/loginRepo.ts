import { prisma } from "@/lib/prisma";

export function findCredentialsUser(email: string, orgSlug?: string) {
  const select = {
    id: true,
    name: true,
    email: true,
    password: true,
    orgId: true,
    role: true,
    archived: true,
    failedLoginCount: true,
    lockedUntil: true,
  } as const;
  if (orgSlug) {
    return prisma.user.findFirst({
      where: { email, org: { slug: orgSlug } },
      select,
    });
  }
  return prisma.user.findUnique({ where: { loginEmail: email }, select });
}

/** One row-locked statement: concurrent failures cannot overwrite each other.
 * Expired lockouts start a fresh budget; attempts during a lock cannot extend it. */
export function recordFailedLogin(
  userId: string,
  now: Date,
  maxAttempts: number,
  lockoutWindowMs: number
) {
  const until = new Date(now.getTime() + lockoutWindowMs);
  return prisma.$executeRaw`
    UPDATE "User"
    SET "failedLoginCount" = CASE
          WHEN "lockedUntil" <= ${now}::timestamp THEN 1
          ELSE "failedLoginCount" + 1
        END,
        "lockedUntil" = CASE
          WHEN (CASE WHEN "lockedUntil" <= ${now}::timestamp THEN 1
                     ELSE "failedLoginCount" + 1 END) >= ${maxAttempts}
          THEN ${until}::timestamp
          ELSE NULL
        END
    WHERE id = ${userId} AND archived = false
      AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${now}::timestamp)
  `;
}

export function clearLoginFailures(userId: string) {
  return prisma.user.updateMany({
    where: { id: userId, archived: false },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
}
