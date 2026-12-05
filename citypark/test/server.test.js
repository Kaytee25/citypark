"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createServer } = require("../server");

test("driver can purchase sandbox parking and an official can verify its plate", async (context) => {
  const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "citypark-test-"));
  const server = createServer({ dataDirectory });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    fs.rmSync(dataDirectory, { recursive: true, force: true });
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function request(url, options = {}, cookie) {
    const response = await fetch(`${baseUrl}${url}`, {
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...options.headers
      }
    });
    return { response, body: await response.json() };
  }

  const signup = await request("/api/register", {
    method: "POST",
    body: JSON.stringify({
      name: "Test Driver",
      email: "driver@example.test",
      password: "A secure test pass"
    })
  });
  assert.equal(signup.response.status, 201);
  const driverCookie = signup.response.headers.get("set-cookie").split(";")[0];

  const zoneList = await request("/api/zones", {}, driverCookie);
  assert.equal(zoneList.response.status, 200);
  assert.equal(zoneList.body.zones.length, 3);
  assert.equal(zoneList.body.zones.find((zone) => zone.id === "joina-demo").predictedVacant30Minutes, 16);
  assert.equal(zoneList.body.zones[0].isIllustrative, true);

  const recommendations = await request("/api/recommendations", {
    method: "POST",
    body: JSON.stringify({
      destination: "Joina City",
      hours: 2,
      maxWalkingMinutes: 10,
      maxBudgetCents: 200
    })
  }, driverCookie);
  assert.equal(recommendations.response.status, 200);
  assert.equal(recommendations.body.recommendations[0].id, "joina-demo");
  assert.equal(recommendations.body.recommendations[0].hours, 2);
  assert.ok(recommendations.body.recommendations.every((zone) => zone.walkMinutes <= 10));

  const checkout = await request("/api/checkout", {
    method: "POST",
    body: JSON.stringify({
      plate: "ab 123-cd",
      hours: 2,
      zoneId: recommendations.body.recommendations[0].id
    })
  }, driverCookie);
  assert.equal(checkout.response.status, 201);
  assert.equal(checkout.body.order.amountCents, 200);
  assert.equal(checkout.body.order.plate, "AB 123-CD");
  assert.equal(checkout.body.order.zoneName, "Joina City area · demo zone");

  const completion = await request(`/api/checkout/${checkout.body.order.id}/complete`, {
    method: "POST",
    body: "{}"
  }, driverCookie);
  assert.equal(completion.response.status, 201);
  assert.match(completion.body.session.token, /^CP-[A-F0-9]{12}$/);

  const officialLogin = await request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: "official@citypark.local",
      password: "CityParkDev!2026"
    })
  });
  assert.equal(officialLogin.response.status, 200);
  const officialCookie = officialLogin.response.headers.get("set-cookie").split(";")[0];

  const lookup = await request("/api/official/lookup", {
    method: "POST",
    body: JSON.stringify({ plate: "AB 123-CD" })
  }, officialCookie);
  assert.equal(lookup.response.status, 200);
  assert.equal(lookup.body.valid, true);
  assert.equal(lookup.body.session.token, completion.body.session.token);
  assert.equal(lookup.body.session.zoneName, "Joina City area · demo zone");

  const observation = await request("/api/official/observations", {
    method: "POST",
    body: JSON.stringify({ zoneId: "joina-demo", occupiedCount: 48 })
  }, officialCookie);
  assert.equal(observation.response.status, 201);
  assert.equal(observation.body.zone.currentOccupied, 48);
  assert.equal(observation.body.zone.predictedVacant30Minutes, 10);

  const invalidObservation = await request("/api/official/observations", {
    method: "POST",
    body: JSON.stringify({ zoneId: "joina-demo", occupiedCount: 51 })
  }, officialCookie);
  assert.equal(invalidObservation.response.status, 400);

  const forbiddenLookup = await request("/api/official/lookup", {
    method: "POST",
    body: JSON.stringify({ plate: "AB 123-CD" })
  }, driverCookie);
  assert.equal(forbiddenLookup.response.status, 403);
});

test("checkout requires an authenticated driver and rejects an invalid duration", async (context) => {
  const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "citypark-test-"));
  const server = createServer({ dataDirectory });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    fs.rmSync(dataDirectory, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const signup = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test Driver",
      email: "duration@example.test",
      password: "A secure test pass"
    })
  });
  const cookie = signup.headers.get("set-cookie").split(";")[0];
  const unauthorized = await fetch(`${baseUrl}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ plate: "AB123", hours: 0 })
  });
  assert.equal(unauthorized.status, 401);

  const invalidDuration = await fetch(`${baseUrl}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ plate: "AB123", hours: 0 })
  });
  assert.equal(invalidDuration.status, 400);
});
