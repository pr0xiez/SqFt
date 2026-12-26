import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmailTakenError } from "@/lib/api/errors";

// A preflight read can race a concurrent insert (#230). Both unique
// indexes must surface the same EmailTakenError as a preflight conflict.
const userCreate = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: { user: { create: userCreate } },
}));

const { createUser } = await import("@/lib/repositories/userRepo");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createUser (email race)", () => {
  it("rethrows Prisma P2002 on email as EmailTakenError", async () => {
    const p2002 = Object.assign(new Error("Unique constraint failed"), {
      code: "P2002",
      meta: { target: ["orgId", "email"] },
    });
    userCreate.mockRejectedValueOnce(p2002);

    await expect(
      createUser("org1", {
        name: "Jane",
        email: "dup@test.dev",
        role: "crew",
        password: "hashed",
      })
    ).rejects.toBeInstanceOf(EmailTakenError);
  });

  it("propagates non-P2002 errors unchanged", async () => {
    const dbError = new Error("connection reset");
    userCreate.mockRejectedValueOnce(dbError);

    await expect(
      createUser("org1", {
        name: "Jane",
        email: "jane@test.dev",
        role: "crew",
        password: "hashed",
      })
    ).rejects.toBe(dbError);
  });

  it("resolves normally on success", async () => {
    const created = {
      id: "u1",
      name: "Jane",
      email: "jane@test.dev",
      role: "crew",
      title: null,
      archived: false,
      createdAt: new Date(),
    };
    userCreate.mockResolvedValueOnce(created);

    await expect(
      createUser("org1", {
        name: "Jane",
        email: "jane@test.dev",
        role: "crew",
        password: "hashed",
      })
    ).resolves.toEqual(created);
  });
});
