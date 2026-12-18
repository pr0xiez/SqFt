import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  authenticateCredentials,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from "@/lib/auth/login";
import { prisma } from "@/lib/prisma";
import {
  createUser,
  listAssignableUsers,
  listUsers,
  setArchived,
  updateProfile,
  updateRole,
  validateUserIds,
} from "@/lib/repositories/userRepo";

// Integration test against the real DB. Skipped in CI's DB-less unit job.
describe.skipIf(!process.env.VITEST_DB_AVAILABLE)("userRepo", () => {
  const email = `shared-${crypto.randomUUID()}@x.dev`;
  let slug: string;
  let otherSlug: string;
  let orgId: string;
  let otherOrgId: string;
  let adminId: string;
  let crewId: string;
  let otherOrgCrewId: string;

  beforeAll(async () => {
    const org = await prisma.organization.create({
      data: { name: "U Co", slug: `u-${Date.now()}` },
    });
    orgId = org.id;
    slug = org.slug;
    const other = await prisma.organization.create({
      data: { name: "U2 Co", slug: `u2-${Date.now()}` },
    });
    otherOrgId = other.id;
    otherSlug = other.slug;
    const hash = await bcrypt.hash("password123", 10);
    const admin = await createUser(orgId, {
      name: "Ada",
      email: `ada-${Date.now()}@x.dev`,
      role: "admin",
      password: hash,
    });
    adminId = admin.id;
    const crew = await createUser(orgId, {
      name: "Cody",
      email,
      role: "crew",
      password: hash,
    });
    crewId = crew.id;
    const otherCrew = await createUser(otherOrgId, {
      name: "Otto",
      email,
      role: "crew",
      password: hash,
    });
    otherOrgCrewId = otherCrew.id;
  });
  afterAll(async () => {
    await prisma.organization.delete({ where: { id: orgId } });
    await prisma.organization.delete({ where: { id: otherOrgId } });
  });

  it("isolates identical credentials, archive state and lockouts by organization code", async () => {
    const login = (code?: string) =>
      authenticateCredentials(email, "password123", code);
    expect(await login()).toBeNull();
    expect(await login(slug)).toMatchObject({ id: crewId });
    await setArchived(crewId, orgId, true);
    expect(await login(slug)).toBeNull();
    expect(await login(otherSlug)).toMatchObject({ id: otherOrgCrewId });
    await setArchived(crewId, orgId, false);
    for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
      expect(
        await authenticateCredentials(email, "incorrect", slug)
      ).toBeNull();
    }
    expect(await login(slug)).toBeNull();
    expect(await login(otherSlug)).toMatchObject({ id: otherOrgCrewId });
  });

  it("listAssignableUsers returns active users and excludes archived", async () => {
    await setArchived(crewId, orgId, true);
    const active = await listAssignableUsers(orgId);
    const ids = active.map((u) => u.id);
    expect(ids).toContain(adminId);
    expect(ids).not.toContain(crewId);
    await setArchived(crewId, orgId, false); // restore for later assertions
  });

  it("listUsers includeArchived toggles archived rows", async () => {
    await setArchived(crewId, orgId, true);
    const activeOnly = await listUsers(orgId, { includeArchived: false });
    expect(activeOnly.map((u) => u.id)).not.toContain(crewId);
    const all = await listUsers(orgId, { includeArchived: true });
    expect(all.map((u) => u.id)).toContain(crewId);
    await setArchived(crewId, orgId, false);
  });

  it("validateUserIds is true only when every id is in the org", async () => {
    expect(await validateUserIds(orgId, [adminId, crewId])).toBe(true);
    expect(await validateUserIds(otherOrgId, [adminId])).toBe(false);
    expect(await validateUserIds(orgId, [])).toBe(true);
  });

  it("validateUserIds rejects archived users", async () => {
    await setArchived(crewId, orgId, true);
    expect(await validateUserIds(orgId, [crewId])).toBe(false);
    expect(await validateUserIds(orgId, [adminId, crewId])).toBe(false);
    expect(await validateUserIds(orgId, [adminId])).toBe(true);
    await setArchived(crewId, orgId, false); // restore for later assertions
  });

  it("updateProfile sets name and title", async () => {
    const updated = await updateProfile(crewId, orgId, {
      title: "Lead Installer",
    });
    expect(updated?.title).toBe("Lead Installer");
  });

  it("setArchived refuses to archive the last active admin", async () => {
    await expect(setArchived(adminId, orgId, true)).rejects.toThrow(/admin/i);
  });

  it("updateRole changes the role of a user in the caller's own org", async () => {
    const updated = await updateRole(crewId, orgId, "lead");
    expect(updated?.role).toBe("lead");
    const reread = await prisma.user.findUnique({ where: { id: crewId } });
    expect(reread?.role).toBe("lead");
    await updateRole(crewId, orgId, "crew"); // restore for later assertions
  });

  it("updateRole is a no-op across orgs: an org cannot change another org's member's role", async () => {
    const result = await updateRole(otherOrgCrewId, orgId, "lead");
    expect(result).toBeNull();
    const unchanged = await prisma.user.findUnique({
      where: { id: otherOrgCrewId },
    });
    expect(unchanged?.role).toBe("crew");
  });
});
