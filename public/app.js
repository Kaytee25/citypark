"use strict";

const homeView = document.querySelector("#home-view");
const publicNav = document.querySelector("#public-nav");
const authView = document.querySelector("#auth-view");
const appView = document.querySelector("#app-view");
const authMessage = document.querySelector("#auth-message");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const driverPanel = document.querySelector("#driver-panel");
const officialPanel = document.querySelector("#official-panel");
const accountBar = document.querySelector("#account-bar");
const accountName = document.querySelector("#account-name");
const checkoutForm = document.querySelector("#checkout-form");
const hoursInput = document.querySelector("#hours-input");
const paymentDialog = document.querySelector("#payment-dialog");
const orderSummary = document.querySelector("#order-summary");
const paymentMessage = document.querySelector("#payment-message");
const historyList = document.querySelector("#history-list");
const lookupResult = document.querySelector("#lookup-result");

let config = { currency: "USD", hourlyRateCents: 100, maxHours: 24 };
let currentOrder = null;
let currentUser = null;

function formatMoney(cents) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: config.currency
  }).format(cents / 100);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function setMessage(element, text, success = false) {
  element.textContent = text;
  element.hidden = !text;
  element.classList.toggle("is-success", success);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error || "Something went wrong. Please try again.");
  }
  return body;
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function showHome() {
  currentUser = null;
  window.scrollTo(0, 0);
  homeView.hidden = false;
  authView.hidden = true;
  appView.hidden = true;
  accountBar.hidden = true;
  publicNav.hidden = false;
  setMessage(authMessage, "");
}

function showAuth(portal = "driver") {
  const isOfficial = portal === "official";
  window.scrollTo(0, 0);
  homeView.hidden = true;
  authView.hidden = false;
  appView.hidden = true;
  accountBar.hidden = true;
  publicNav.hidden = true;
  document.querySelector("#portal-eyebrow").textContent = isOfficial
    ? "FOR PARKING TEAMS"
    : "FOR DRIVERS";
  document.querySelector("#portal-title").textContent = isOfficial
    ? "A clearer view for parking teams."
    : "Your parking, made simpler.";
  document.querySelector("#portal-copy").textContent = isOfficial
    ? "Sign in with your official account to check a vehicle plate and verify its current parking token."
    : "Choose your parking time online and keep your time-limited parking token close.";
  document.querySelector("#auth-card-title").textContent = isOfficial
    ? "OFFICIAL PORTAL"
    : "DRIVER PORTAL";
  document.querySelector("#register-tab").hidden = isOfficial;
  document.querySelector("#auth-footnote").textContent = isOfficial
    ? "Use the official account provided by your organization."
    : "Officials sign in with their organization-issued account.";
  selectAuthTab("login");
}

function showApp(user) {
  currentUser = user;
  window.scrollTo(0, 0);
  homeView.hidden = true;
  authView.hidden = true;
  appView.hidden = false;
  publicNav.hidden = true;
  accountBar.hidden = false;
  accountName.textContent = user.name;
  document.querySelector("#welcome-heading").textContent = `Welcome, ${user.name.split(" ")[0]}`;
  document.querySelector("#welcome-copy").textContent = user.role === "official"
    ? "Look up a vehicle plate to verify its current parking status."
    : "Manage your parking time and keep your active tokens close.";
  driverPanel.hidden = user.role !== "driver";
  officialPanel.hidden = user.role !== "official";
  setMessage(authMessage, "");

  if (user.role === "driver") {
    setMessage(document.querySelector("#driver-message"), "");
    loadHistory();
  }
}

function selectAuthTab(mode) {
  const loginSelected = mode === "login";
  document.querySelector("#login-tab").classList.toggle("is-selected", loginSelected);
  document.querySelector("#login-tab").setAttribute("aria-selected", String(loginSelected));
  document.querySelector("#register-tab").classList.toggle("is-selected", !loginSelected);
  document.querySelector("#register-tab").setAttribute("aria-selected", String(!loginSelected));
  loginForm.hidden = !loginSelected;
  registerForm.hidden = loginSelected;
  setMessage(authMessage, "");
}

function addSummaryRow(label, value, total = false) {
  const row = document.createElement("div");
  row.className = total ? "summary-row total" : "summary-row";
  const name = document.createElement("span");
  name.textContent = label;
  const detail = document.createElement("strong");
  detail.textContent = value;
  row.append(name, detail);
  orderSummary.append(row);
}

function renderOrder(order) {
  orderSummary.replaceChildren();
  addSummaryRow("Vehicle", order.plate);
  addSummaryRow("Parking time", `${order.hours} ${order.hours === 1 ? "hour" : "hours"}`);
  addSummaryRow("Sandbox rate", `${formatMoney(config.hourlyRateCents)} per hour`);
  addSummaryRow("Total due", formatMoney(order.amountCents), true);
}

function renderHistory(sessions) {
  historyList.replaceChildren();
  if (sessions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "No parking tokens yet. Start by entering a plate and choosing your time.";
    historyList.append(empty);
    return;
  }

  for (const session of sessions) {
    const card = document.createElement("article");
    card.className = "history-item";
    const info = document.createElement("div");
    const plate = document.createElement("h3");
    plate.textContent = session.plate;
    const details = document.createElement("p");
    details.textContent = `${session.hours} ${session.hours === 1 ? "hour" : "hours"} · Token ${session.token}`;
    const expiry = document.createElement("p");
    expiry.textContent = `Valid until ${formatDate(session.expiresAt)}`;
    info.append(plate, details, expiry);

    const meta = document.createElement("div");
    meta.className = "history-meta";
    const amount = document.createElement("strong");
    amount.textContent = formatMoney(session.amountCents);
    const status = document.createElement("span");
    status.className = `status-pill${session.status === "expired" ? " is-expired" : ""}`;
    status.textContent = session.status;
    meta.append(amount, status);
    card.append(info, meta);
    historyList.append(card);
  }
}

async function loadHistory() {
  try {
    const result = await api("/api/history");
    renderHistory(result.sessions);
  } catch (error) {
    setMessage(document.querySelector("#driver-message"), error.message);
  }
}

function setBusy(form, busy) {
  const submit = form.querySelector('button[type="submit"]');
  if (submit) {
    submit.disabled = busy;
  }
}

document.querySelector("#login-tab").addEventListener("click", () => selectAuthTab("login"));
document.querySelector("#register-tab").addEventListener("click", () => selectAuthTab("register"));
document.querySelector("#back-home").addEventListener("click", showHome);

for (const button of document.querySelectorAll("[data-open-portal]")) {
  button.addEventListener("click", () => showAuth(button.dataset.openPortal));
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(loginForm, true);
  try {
    const result = await api("/api/login", {
      method: "POST",
      body: JSON.stringify(formValues(loginForm))
    });
    loginForm.reset();
    showApp(result.user);
  } catch (error) {
    setMessage(authMessage, error.message);
  } finally {
    setBusy(loginForm, false);
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(registerForm, true);
  try {
    const result = await api("/api/register", {
      method: "POST",
      body: JSON.stringify(formValues(registerForm))
    });
    registerForm.reset();
    showApp(result.user);
  } catch (error) {
    setMessage(authMessage, error.message);
  } finally {
    setBusy(registerForm, false);
  }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST", body: "{}" });
    showHome();
  } catch (error) {
    setMessage(authMessage, error.message);
  }
});

hoursInput.addEventListener("change", () => {
  document.querySelector("#total-price").textContent =
    formatMoney(Number(hoursInput.value) * config.hourlyRateCents);
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(document.querySelector("#driver-message"), "");
  setBusy(checkoutForm, true);
  try {
    const formData = formValues(checkoutForm);
    const result = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({ plate: formData.plate, hours: Number(formData.hours) })
    });
    currentOrder = result.order;
    renderOrder(currentOrder);
    setMessage(paymentMessage, "");
    paymentDialog.showModal();
  } catch (error) {
    setMessage(document.querySelector("#driver-message"), error.message);
  } finally {
    setBusy(checkoutForm, false);
  }
});

document.querySelector("#cancel-payment").addEventListener("click", () => {
  paymentDialog.close();
});

document.querySelector("#complete-payment").addEventListener("click", async (event) => {
  if (!currentOrder) {
    return;
  }
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await api(`/api/checkout/${currentOrder.id}/complete`, {
      method: "POST",
      body: "{}"
    });
    paymentDialog.close();
    const session = result.session;
    setMessage(
      document.querySelector("#driver-message"),
      `Sandbox payment complete. Token ${session.token} is valid until ${formatDate(session.expiresAt)}.`,
      true
    );
    checkoutForm.reset();
    hoursInput.value = "1";
    document.querySelector("#total-price").textContent = formatMoney(config.hourlyRateCents);
    await loadHistory();
  } catch (error) {
    setMessage(paymentMessage, error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#lookup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  lookupResult.hidden = true;
  try {
    const result = await api("/api/official/lookup", {
      method: "POST",
      body: JSON.stringify(formValues(form))
    });
    lookupResult.replaceChildren();
    lookupResult.classList.toggle("is-invalid", !result.valid);
    const heading = document.createElement("div");
    heading.className = "result-status";
    heading.textContent = result.valid ? "Parking is valid" : "No active parking found";
    const plate = document.createElement("p");
    plate.textContent = `Plate: ${result.plate}`;
    lookupResult.append(heading, plate);
    if (result.session) {
      const token = document.createElement("p");
      token.textContent = `Token: ${result.session.token}`;
      const expiry = document.createElement("p");
      expiry.textContent = `${result.valid ? "Valid" : "Expired"} ${result.valid ? "until" : "at"} ${formatDate(result.session.expiresAt)}`;
      lookupResult.append(token, expiry);
    } else {
      const detail = document.createElement("p");
      detail.textContent = "No parking token has been recorded for this plate.";
      lookupResult.append(detail);
    }
    lookupResult.hidden = false;
    setMessage(document.querySelector("#official-message"), "");
  } catch (error) {
    setMessage(document.querySelector("#official-message"), error.message);
  } finally {
    setBusy(form, false);
  }
});

async function initialize() {
  try {
    config = await api("/api/config");
    document.querySelector("#hourly-rate").textContent = `${formatMoney(config.hourlyRateCents)} per hour`;
    hoursInput.replaceChildren();
    for (let hours = 1; hours <= config.maxHours; hours += 1) {
      const option = document.createElement("option");
      option.value = String(hours);
      option.textContent = `${hours} ${hours === 1 ? "hour" : "hours"} · ${formatMoney(hours * config.hourlyRateCents)}`;
      hoursInput.append(option);
    }
    document.querySelector("#total-price").textContent = formatMoney(config.hourlyRateCents);

    const result = await api("/api/me");
    if (result.user) {
      showApp(result.user);
    }
  } catch (error) {
    setMessage(authMessage, error.message);
  }
}

initialize();
