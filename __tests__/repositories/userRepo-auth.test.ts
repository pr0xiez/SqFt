import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const findFirst = vi.fn();
const count = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique, findFirst, count },
  },
}));

const { countUsersForAdmin } = await import("@/lib/repositories/userRepo");

const { findCredentialsUser } = await import("@/lib/repositories/loginRepo");

beforeEach(() => vi.clearAllMocks());

describe("findCredentialsUser", () => {
  it("returns null when no user matches the email", async () => {
    findUnique.mockResolvedValue(null);
    expect(await findCredentialsUser("nobody@example.com")).toBeNull();
  });

  it("never falls back to a global account when a code is provided", async () => {
    findFirst.mockResolvedValue(null);
    expect(await findCredentialsUser("ada@example.com", "acme")).toBeNull();
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: "ada@example.com", org: { slug: "acme" } },
      })
    );
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("uses only the login email when no organization code is supplied", async () => {
    const row = {
      id: "u1",
      name: "Ada",
      email: "ada@example.com",
      password: "$2a$10$hashedvalue",
      orgId: "org1",
      role: "admin",
      archived: false,
    };
    findUnique.mockResolvedValue(row);
    const result = await findCredentialsUser("ada@example.com");
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { loginEmail: "ada@example.com" } })
    );
    expect(result).toEqual(row);
  });
});

describe("countUsersForAdmin", () => {
  it("returns the platform-wide user count with no where filter", async () => {
    count.mockResolvedValue(42);
    expect(await countUsersForAdmin()).toBe(42);
    expect(count).toHaveBeenCalledWith();
  });
});
