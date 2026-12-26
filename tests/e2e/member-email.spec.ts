import { expect, test } from "@playwright/test";
import {
  createOrg,
  loginViaForm,
  SUPER_ADMIN_EMAIL,
  SUPER_ADMIN_PASSWORD,
} from "./fixtures/org";
import { loginAsTestUser } from "./fixtures/users";

test("member creation and sign-in are isolated even with identical platform credentials", async ({
  browser,
  context,
}) => {
  const org = await createOrg(browser, "member-email");
  await loginViaForm(context, org.adminEmail, org.adminPassword);
  const create = async (email: string) => {
    const data = {
      name: "Member",
      email,
      role: "admin",
      password: SUPER_ADMIN_PASSWORD,
    };
    const response = await context.request.post("/api/users", { data });
    expect(response.status()).toBe(201);
    const member = await response.json();
    expect(member).toMatchObject({ email, id: expect.any(String) });
    const list = await context.request.get("/api/users");
    expect(await list.json()).toContainEqual(member);
    const duplicate = await context.request.post("/api/users", { data });
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).error.code).toBe("EMAIL_TAKEN");
    return {
      headers: Object.keys(response.headers()).sort(),
      contentType: response.headers()["content-type"],
      body: { ...member, email: null, id: null, createdAt: null },
    };
  };
  const unused = await create(`new-${org.adminEmail}`);
  expect(await create(SUPER_ADMIN_EMAIL)).toEqual(unused);

  const memberContext = await browser.newContext();
  try {
    await loginAsTestUser(await memberContext.newPage(), {
      orgSlug: org.slug,
      email: SUPER_ADMIN_EMAIL,
      password: SUPER_ADMIN_PASSWORD,
      role: "admin",
      id: "",
    });
    const session = await memberContext.request.get("/api/auth/session");
    expect((await session.json()).user).toMatchObject({
      orgId: org.orgId,
      isSuperAdmin: false,
    });
    expect((await memberContext.request.get("/api/admin/orgs")).status()).toBe(
      403
    );
  } finally {
    await memberContext.close();
  }
});
