import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/estimate-review/[token]/approve/route";
import { approveEstimateByToken } from "@/lib/repositories";
import { makeRequest, params } from "./_helpers";

vi.mock("@/lib/tenant", () => ({
  getOrgId: vi.fn().mockRejectedValue(new Error("public")),
}));
vi.mock("@/lib/repositories", () => ({ approveEstimateByToken: vi.fn() }));
vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, after: vi.fn((cb: () => void) => cb()) };
});

const mockApprove = vi.mocked(approveEstimateByToken);
const token = "seed-token-1234567890";
const url = `http://x/api/estimate-review/${token}/approve`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("VERCEL", "1");
});

afterEach(() => vi.unstubAllEnvs());

describe("POST /api/estimate-review/[token]/approve", () => {
  it("passes the reviewed version and platform-verified IP, ignoring spoofed x-forwarded-for", async () => {
    mockApprove.mockResolvedValue("ok");
    const res = await POST(
      makeRequest("POST", url, undefined, {
        "X-Estimate-Version": "reviewed",
        "x-forwarded-for": "6.6.6.6",
        "x-vercel-forwarded-for": "203.0.113.9",
      }),
      params({ token })
    );
    expect(res.status).toBe(200);
    expect(mockApprove).toHaveBeenCalledWith(
      expect.objectContaining({
        token,
        priceVersion: "reviewed",
        ip: "203.0.113.9",
      })
    );
  });

  it.each([
    ["changed", 409, "ESTIMATE_CHANGED"],
    ["not_found", 404, "NOT_FOUND"],
    ["already_approved", 409, "CONFLICT"],
    ["declined", 409, "CONFLICT"],
  ] as const)("maps %s to %i", async (result, status, code) => {
    mockApprove.mockResolvedValue(result);
    const res = await POST(
      makeRequest("POST", url, undefined, {
        "X-Estimate-Version": "reviewed",
      }),
      params({ token })
    );
    expect(res.status).toBe(status);
    expect((await res.json()).error.code).toBe(code);
  });

  it("gives pre-update tabs a reload message instead of a silent refresh", async () => {
    mockApprove.mockResolvedValue("changed");
    const res = await POST(makeRequest("POST", url), params({ token }));
    expect(mockApprove).toHaveBeenCalledWith(
      expect.objectContaining({ priceVersion: null })
    );
    expect(res.status).toBe(428);
    expect((await res.json()).error.message).toMatch(/reload/i);
  });
});
