"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const SESSION_COOKIE = "citypark_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_HOURS = 24;
const MAX_WALKING_MINUTES = 30;
const DEFAULT_OFFICIAL_EMAIL = "official@citypark.local";
const DEFAULT_OFFICIAL_PASSWORD = "CityParkDev!2026";
const DEMO_ZONES = [
  {
    id: "joina-demo",
    name: "Joina City area · demo zone",
    capacity: 50,
    initialOccupied: 42,
    expectedArrivals30: 4,
    expectedDepartures30: 12,
    walkMinutes: 4
  },
  {
    id: "market-demo",
    name: "Market Street · demo zone",
    capacity: 80,
    initialOccupied: 67,
    expectedArrivals30: 10,
    expectedDepartures30: 6,
    walkMinutes: 8
  },
  {
    id: "civic-demo",
    name: "Civic Centre · demo zone",
    capacity: 35,
    initialOccupied: 18,
    expectedArrivals30: 3,
    expectedDepartures30: 4,
    walkMinutes: 12
  }
];
const PUBLIC_FILES = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]]
]);

function passwordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createPasswordRecord(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: passwordHash(password, salt) };
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(passwordHash(password, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function normalizePlate(value) {
  if (typeof value !== "string") {
    return null;
  }

  const plate = value.trim().toUpperCase().replace(/\s+/g, " ");
  return /^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(plate) ? plate : null;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function publicSession(session) {
  return {
    id: session.id,
    plate: session.plate,
    zoneId: session.zoneId || null,
    zoneName: session.zoneName || null,
    hours: session.hours,
    amountCents: session.amountCents,
    currency: session.currency,
    token: session.token,
    startsAt: session.startsAt,
    expiresAt: session.expiresAt,
    status: Date.now() < Date.parse(session.expiresAt) ? "active" : "expired"
  };
}

function sendJson(response, status, body, extraHeaders) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const contentType = request.headers["content-type"] || "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
      reject(Object.assign(new Error("Send request data as JSON."), { status: 415 }));
      return;
    }

    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request is too large."), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function getCookie(request, name) {
  const cookieHeader = request.headers.cookie || "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) {
      continue;
    }
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

function createServer(options = {}) {
  const dataDirectory = options.dataDirectory || process.env.DATA_DIR || path.join(__dirname, "data");
  const dataFile = path.join(dataDirectory, "citypark.json");
  const currency = options.currency || process.env.CURRENCY || "USD";
  const hourlyRateCents = options.hourlyRateCents || Number(process.env.HOURLY_RATE_CENTS || 100);
  const production = options.production === undefined
    ? process.env.NODE_ENV === "production"
    : options.production;
  const officialEmail = (options.officialEmail || process.env.OFFICIAL_EMAIL || DEFAULT_OFFICIAL_EMAIL)
    .trim()
    .toLowerCase();
  const officialPassword = options.officialPassword || process.env.OFFICIAL_PASSWORD
    || (production ? "" : DEFAULT_OFFICIAL_PASSWORD);

  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("CURRENCY must be a three-letter currency code.");
  }
  if (!Number.isSafeInteger(hourlyRateCents) || hourlyRateCents <= 0) {
    throw new Error("HOURLY_RATE_CENTS must be a positive whole number.");
  }
  if (!officialPassword || officialPassword.length < 10) {
    throw new Error("Set OFFICIAL_PASSWORD to at least 10 characters before starting in production.");
  }

  fs.mkdirSync(dataDirectory, { recursive: true });
  let state;
  if (fs.existsSync(dataFile)) {
    state = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    if (!state || !Array.isArray(state.users) || !Array.isArray(state.orders)
      || !Array.isArray(state.parkingSessions)) {
      throw new Error("The Citypark data file has an invalid format.");
    }
    if (!Array.isArray(state.observations)) {
      state.observations = [];
    }
  } else {
    state = { users: [], orders: [], parkingSessions: [], observations: [] };
  }

  const persist = () => {
    const temporaryFile = `${dataFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryFile, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(temporaryFile, dataFile);
  };

  let official = state.users.find((user) => user.email === officialEmail);
  if (!official) {
    const credentials = createPasswordRecord(officialPassword);
    official = {
      id: crypto.randomUUID(),
      name: "Citypark Official",
      email: officialEmail,
      role: "official",
      passwordSalt: credentials.salt,
      passwordHash: credentials.hash,
      createdAt: new Date().toISOString()
    };
    state.users.push(official);
    persist();
  }

  const sessions = new Map();
  const loginAttempts = new Map();
  const isProduction = production;

  function getZoneForecast(zone) {
    const observation = state.observations
      .filter((entry) => entry.zoneId === zone.id)
      .sort((left, right) => Date.parse(right.observedAt) - Date.parse(left.observedAt))[0];
    const currentOccupied = observation ? observation.occupiedCount : zone.initialOccupied;
    const predictedOccupied = Math.max(
      0,
      Math.min(zone.capacity, currentOccupied + zone.expectedArrivals30 - zone.expectedDepartures30)
    );
    return {
      id: zone.id,
      name: zone.name,
      capacity: zone.capacity,
      currentOccupied,
      currentVacant: zone.capacity - currentOccupied,
      predictedOccupied30Minutes: predictedOccupied,
      predictedVacant30Minutes: zone.capacity - predictedOccupied,
      expectedArrivals30Minutes: zone.expectedArrivals30,
      expectedDepartures30Minutes: zone.expectedDepartures30,
      walkMinutes: zone.walkMinutes,
      hourlyRateCents,
      currency,
      observedAt: observation ? observation.observedAt : null,
      dataSource: observation ? "manual observation" : "illustrative sample",
      isIllustrative: true
    };
  }

  function persistSessionCookie(response, token) {
    const secure = isProduction ? "; Secure" : "";
    response.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure}`
    );
  }

  function getCurrentUser(request) {
    const token = getCookie(request, SESSION_COOKIE);
    const session = token && sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
      if (token) {
        sessions.delete(token);
      }
      return null;
    }
    return state.users.find((user) => user.id === session.userId) || null;
  }

  function requireUser(request, role) {
    const user = getCurrentUser(request);
    if (!user) {
      throw Object.assign(new Error("Please sign in to continue."), { status: 401 });
    }
    if (role && user.role !== role) {
      throw Object.assign(new Error("You do not have permission to do that."), { status: 403 });
    }
    return user;
  }

  function checkOrigin(request) {
    const origin = request.headers.origin;
    let originHost;
    try {
      originHost = origin ? new URL(origin).host : null;
    } catch {
      throw Object.assign(new Error("Cross-origin requests are not allowed."), { status: 403 });
    }
    if (originHost && originHost !== request.headers.host) {
      throw Object.assign(new Error("Cross-origin requests are not allowed."), { status: 403 });
    }
  }

  function setLoginSession(request, response, user) {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { userId: user.id, expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000 });
    persistSessionCookie(response, token);
    loginAttempts.delete(request.socket.remoteAddress || "unknown");
  }

  function rateLimitLogin(request) {
    const key = request.socket.remoteAddress || "unknown";
    const now = Date.now();
    const attempt = loginAttempts.get(key);
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      throw Object.assign(new Error("Too many sign-in attempts. Try again in 15 minutes."), { status: 429 });
    }
    if (!attempt || attempt.resetAt <= now) {
      loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      attempt.count += 1;
    }
  }

  const server = http.createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    );
    if (isProduction) {
      response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    try {
      const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
      const pathname = requestUrl.pathname;

      if (request.method === "GET" && PUBLIC_FILES.has(pathname)) {
        const [fileName, contentType] = PUBLIC_FILES.get(pathname);
        response.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "no-cache"
        });
        response.end(fs.readFileSync(path.join(__dirname, "public", fileName)));
        return;
      }

      if (request.method === "GET" && pathname === "/api/health") {
        sendJson(response, 200, { status: "ok" });
        return;
      }
      if (request.method === "GET" && pathname === "/api/config") {
        sendJson(response, 200, {
          currency,
          hourlyRateCents,
          maxHours: MAX_HOURS,
          paymentMode: "sandbox"
        });
        return;
      }
      if (request.method === "GET" && pathname === "/api/me") {
        const user = getCurrentUser(request);
        sendJson(response, 200, { user: user ? publicUser(user) : null });
        return;
      }
      if (request.method === "GET" && pathname === "/api/zones") {
        requireUser(request);
        sendJson(response, 200, {
          zones: DEMO_ZONES.map(getZoneForecast),
          forecastMethod: "Current occupancy + illustrative expected arrivals - illustrative expected departures",
          notice: "Demo estimates only: availability is not live, measured, or reserved."
        });
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        checkOrigin(request);
      }

      if (request.method === "POST" && pathname === "/api/register") {
        const body = await readJson(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";
        if (name.length < 2 || name.length > 80) {
          throw Object.assign(new Error("Enter a name between 2 and 80 characters."), { status: 400 });
        }
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw Object.assign(new Error("Enter a valid email address."), { status: 400 });
        }
        if (password.length < 10 || password.length > 128) {
          throw Object.assign(new Error("Password must be between 10 and 128 characters."), { status: 400 });
        }
        if (state.users.some((user) => user.email === email)) {
          throw Object.assign(new Error("An account with that email already exists."), { status: 409 });
        }

        const credentials = createPasswordRecord(password);
        const user = {
          id: crypto.randomUUID(),
          name,
          email,
          role: "driver",
          passwordSalt: credentials.salt,
          passwordHash: credentials.hash,
          createdAt: new Date().toISOString()
        };
        state.users.push(user);
        persist();
        setLoginSession(request, response, user);
        sendJson(response, 201, { user: publicUser(user) });
        return;
      }

      if (request.method === "POST" && pathname === "/api/login") {
        rateLimitLogin(request);
        const body = await readJson(request);
        const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        const password = typeof body.password === "string" ? body.password : "";
        const user = state.users.find((candidate) => candidate.email === email);
        if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
          throw Object.assign(new Error("Email or password is incorrect."), { status: 401 });
        }
        setLoginSession(request, response, user);
        sendJson(response, 200, { user: publicUser(user) });
        return;
      }

      if (request.method === "POST" && pathname === "/api/logout") {
        const token = getCookie(request, SESSION_COOKIE);
        if (token) {
          sessions.delete(token);
        }
        response.setHeader(
          "Set-Cookie",
          `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${isProduction ? "; Secure" : ""}`
        );
        sendJson(response, 200, { ok: true });
        return;
      }

      if (request.method === "GET" && pathname === "/api/history") {
        const user = requireUser(request, "driver");
        const history = state.parkingSessions
          .filter((session) => session.userId === user.id)
          .sort((left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt))
          .map(publicSession);
        sendJson(response, 200, { sessions: history });
        return;
      }

      if (request.method === "POST" && pathname === "/api/recommendations") {
        requireUser(request, "driver");
        const body = await readJson(request);
        const destination = typeof body.destination === "string" ? body.destination.trim() : "";
        const hours = Number(body.hours);
        const maxWalkingMinutes = Number(body.maxWalkingMinutes);
        const maxBudgetCents = body.maxBudgetCents === null || body.maxBudgetCents === undefined
          ? null
          : Number(body.maxBudgetCents);
        if (destination.length < 2 || destination.length > 100) {
          throw Object.assign(new Error("Enter a destination between 2 and 100 characters."), { status: 400 });
        }
        if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) {
          throw Object.assign(new Error(`Choose between 1 and ${MAX_HOURS} hours.`), { status: 400 });
        }
        if (!Number.isInteger(maxWalkingMinutes) || maxWalkingMinutes < 1
          || maxWalkingMinutes > MAX_WALKING_MINUTES) {
          throw Object.assign(new Error(`Choose a walking limit between 1 and ${MAX_WALKING_MINUTES} minutes.`), { status: 400 });
        }
        if (maxBudgetCents !== null
          && (!Number.isSafeInteger(maxBudgetCents) || maxBudgetCents < 0)) {
          throw Object.assign(new Error("Enter a valid budget or leave it blank."), { status: 400 });
        }

        const recommendations = DEMO_ZONES
          .map(getZoneForecast)
          .filter((zone) => zone.walkMinutes <= maxWalkingMinutes)
          .map((zone) => ({
            ...zone,
            hours,
            estimatedAmountCents: zone.hourlyRateCents * hours,
            reason: `${zone.predictedVacant30Minutes} estimated spaces in 30 minutes · ${zone.walkMinutes} min walk to your destination`
          }))
          .filter((zone) => maxBudgetCents === null || zone.estimatedAmountCents <= maxBudgetCents)
          .sort((left, right) => (
            (right.predictedVacant30Minutes / right.capacity) - (left.predictedVacant30Minutes / left.capacity)
            || left.walkMinutes - right.walkMinutes
          ));

        sendJson(response, 200, {
          destination,
          hours,
          recommendations,
          ranking: "Rule-based demo ranking using estimated vacancies and walking time; CAIMEX is not connected.",
          notice: "All zone, distance, occupancy, and forecast values are illustrative. This is not a reservation."
        });
        return;
      }

      if (request.method === "POST" && pathname === "/api/official/observations") {
        requireUser(request, "official");
        const body = await readJson(request);
        const zone = DEMO_ZONES.find((candidate) => candidate.id === body.zoneId);
        const occupiedCount = Number(body.occupiedCount);
        if (!zone) {
          throw Object.assign(new Error("Choose a valid demo zone."), { status: 400 });
        }
        if (!Number.isInteger(occupiedCount) || occupiedCount < 0 || occupiedCount > zone.capacity) {
          throw Object.assign(new Error(`Occupied bays must be between 0 and ${zone.capacity}.`), { status: 400 });
        }
        state.observations.push({
          id: crypto.randomUUID(),
          zoneId: zone.id,
          occupiedCount,
          observedAt: new Date().toISOString()
        });
        if (state.observations.length > 1000) {
          state.observations.splice(0, state.observations.length - 1000);
        }
        persist();
        sendJson(response, 201, { zone: getZoneForecast(zone) });
        return;
      }

      if (request.method === "POST" && pathname === "/api/checkout") {
        const user = requireUser(request, "driver");
        const body = await readJson(request);
        const plate = normalizePlate(body.plate);
        const hours = Number(body.hours);
        const zone = body.zoneId === undefined
          ? DEMO_ZONES[0]
          : DEMO_ZONES.find((candidate) => candidate.id === body.zoneId);
        if (!plate) {
          throw Object.assign(new Error("Enter a valid plate (2–12 letters, numbers, spaces or hyphens)."), { status: 400 });
        }
        if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) {
          throw Object.assign(new Error(`Choose between 1 and ${MAX_HOURS} hours.`), { status: 400 });
        }
        if (!zone) {
          throw Object.assign(new Error("Choose a valid demo parking zone."), { status: 400 });
        }
        const order = {
          id: crypto.randomUUID(),
          userId: user.id,
          plate,
          zoneId: zone.id,
          zoneName: zone.name,
          hours,
          amountCents: hours * hourlyRateCents,
          currency,
          status: "pending",
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString()
        };
        state.orders.push(order);
        persist();
        sendJson(response, 201, { order });
        return;
      }

      const completeMatch = request.method === "POST"
        ? pathname.match(/^\/api\/checkout\/([0-9a-f-]+)\/complete$/i)
        : null;
      if (completeMatch) {
        const user = requireUser(request, "driver");
        const order = state.orders.find((candidate) => candidate.id === completeMatch[1]);
        if (!order || order.userId !== user.id) {
          throw Object.assign(new Error("Checkout was not found."), { status: 404 });
        }
        if (order.status !== "pending") {
          throw Object.assign(new Error("This checkout has already been completed."), { status: 409 });
        }
        if (Date.now() >= Date.parse(order.expiresAt)) {
          order.status = "expired";
          persist();
          throw Object.assign(new Error("Checkout expired. Please start again."), { status: 410 });
        }

        order.status = "demo_paid";
        order.completedAt = new Date().toISOString();
        const parkingSession = {
          id: crypto.randomUUID(),
          orderId: order.id,
          userId: user.id,
          plate: order.plate,
          zoneId: order.zoneId,
          zoneName: order.zoneName,
          hours: order.hours,
          amountCents: order.amountCents,
          currency,
          token: `CP-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
          startsAt: order.completedAt,
          expiresAt: new Date(Date.now() + order.hours * 60 * 60 * 1000).toISOString(),
          paymentStatus: "demo_paid"
        };
        state.parkingSessions.push(parkingSession);
        persist();
        sendJson(response, 201, { session: publicSession(parkingSession) });
        return;
      }

      if (request.method === "POST" && pathname === "/api/official/lookup") {
        requireUser(request, "official");
        const body = await readJson(request);
        const plate = normalizePlate(body.plate);
        if (!plate) {
          throw Object.assign(new Error("Enter a valid plate to check."), { status: 400 });
        }
        const matching = state.parkingSessions
          .filter((session) => session.plate === plate)
          .sort((left, right) => Date.parse(right.startsAt) - Date.parse(left.startsAt));
        const active = matching.find((session) => (
          Date.now() >= Date.parse(session.startsAt) && Date.now() < Date.parse(session.expiresAt)
        ));
        const latest = active || matching[0] || null;
        sendJson(response, 200, {
          plate,
          valid: Boolean(active),
          session: latest ? {
            token: latest.token,
            zoneName: latest.zoneName || null,
            startsAt: latest.startsAt,
            expiresAt: latest.expiresAt,
            status: active ? "active" : "expired"
          } : null
        });
        return;
      }

      sendJson(response, 404, { error: "Not found." });
    } catch (error) {
      if (response.headersSent || response.destroyed) {
        return;
      }
      const status = Number.isInteger(error.status) ? error.status : 500;
      if (status >= 500) {
        console.error(error);
      }
      sendJson(response, status, {
        error: status >= 500 ? "An unexpected server error occurred." : error.message
      });
    }
  });

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer();
  server.listen(port, () => {
    console.log(`Citypark is running at http://localhost:${port}`);
    if (process.env.NODE_ENV !== "production") {
      console.log(`Local official account: ${process.env.OFFICIAL_EMAIL || DEFAULT_OFFICIAL_EMAIL}`);
      if (!process.env.OFFICIAL_PASSWORD) {
        console.log(`Local official password: ${DEFAULT_OFFICIAL_PASSWORD}`);
      }
    }
  });
}

module.exports = { createServer, normalizePlate };
