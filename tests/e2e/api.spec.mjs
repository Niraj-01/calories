import { expect, test } from "@playwright/test";

// Nothing that spends money or touches an account may answer a stranger.
for (const [method, path] of [["post", "/api/chat-log"], ["post", "/api/analyze-food"], ["delete", "/api/account"]]) {
  test(`${path} refuses anonymous and forged callers`, async ({ request }) => {
    const data = { messages: [{ role: "user", text: "hi" }] };
    expect((await request[method](path, { data })).status()).toBe(401);
    expect((await request[method](path, { data, headers: { Authorization: "Bearer not.a.token" } })).status()).toBe(401);
  });
}

test("the product proxy only takes real barcodes", async ({ request }) => {
  for (const q of ["barcode=../../admin", "barcode=12", "barcode=", "q=a", ""]) {
    expect((await request.get(`/api/off?${q}`)).status(), q).toBe(400);
  }
});

test("pages carry the security headers", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toMatch(/'nonce-/);
  expect(h["x-content-type-options"]).toBe("nosniff");
});
