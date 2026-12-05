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
const operationsPanel = document.querySelector("#operations-panel");
const accountBar = document.querySelector("#account-bar");
const accountName = document.querySelector("#account-name");
const checkoutForm = document.querySelector("#checkout-form");
const recommendForm = document.querySelector("#recommend-form");
const hoursInput = document.querySelector("#hours-input");
const paymentDialog = document.querySelector("#payment-dialog");
const orderSummary = document.querySelector("#order-summary");
const paymentMessage = document.querySelector("#payment-message");
const historyList = document.querySelector("#history-list");
const lookupResult = document.querySelector("#lookup-result");
const recommendationsList = document.querySelector("#recommendations");

let config = { currency: "USD", hourlyRateCents: 100, maxHours: 24 };
let currentOrder = null;
let currentUser = null;
let selectedZone = null;
let zones = [];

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
  operationsPanel.hidden = user.role !== "official";
  setMessage(authMessage, "");
  loadZones();

  if (user.role === "driver") {
    setMessage(document.querySelector("#driver-message"), "");
    loadHistory();
    selectedZone = null;
    updateSelectedZone();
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
  addSummaryRow("Parking zone", order.zoneName);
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
    details.textContent = `${session.zoneName || "Parking zone"} · ${session.hours} ${session.hours === 1 ? "hour" : "hours"} · Token ${session.token}`;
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

function updateTotal() {
  const amount = Number(hoursInput.value) * config.hourlyRateCents;
  document.querySelector("#total-price").textContent = formatMoney(amount);
}

function updateSelectedZone() {
  const summary = document.querySelector("#selected-zone");
  const checkoutButton = document.querySelector("#checkout-button");
  summary.replaceChildren();
  if (!selectedZone) {
    summary.classList.add("is-empty");
    summary.textContent = "Choose a suggested parking zone to continue.";
    checkoutButton.disabled = true;
    updateTotal();
    return;
  }

  summary.classList.remove("is-empty");
  const name = document.createElement("strong");
  name.textContent = selectedZone.name;
  const detail = document.createElement("span");
  detail.textContent = `${selectedZone.predictedVacant30Minutes} estimated spaces in 30 minutes · ${selectedZone.walkMinutes} min walk`;
  const price = document.createElement("span");
  price.className = "selected-zone-price";
  price.textContent = formatMoney(selectedZone.hourlyRateCents) + " / hour";
  summary.append(name, detail, price);
  checkoutButton.disabled = false;
  updateTotal();
}

function renderRecommendations(result) {
  recommendationsList.replaceChildren();
  if (result.recommendations.length === 0) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "No demo zones match those limits. Try allowing a longer walk or a higher budget.";
    recommendationsList.append(empty);
    return;
  }

  for (const zone of result.recommendations) {
    const card = document.createElement("article");
    card.className = "recommendation-card";
    const content = document.createElement("div");
    content.className = "recommendation-content";
    const name = document.createElement("h3");
    name.textContent = zone.name;
    const status = document.createElement("p");
    status.className = "recommendation-availability";
    status.textContent = `${zone.predictedVacant30Minutes} estimated vacant of ${zone.capacity} bays in 30 min`;
    const description = document.createElement("p");
    description.textContent = `${zone.walkMinutes} min illustrative walk · ${formatMoney(zone.estimatedAmountCents)} for ${zone.hours} ${zone.hours === 1 ? "hour" : "hours"}`;
    const note = document.createElement("p");
    note.className = "recommendation-reason";
    note.textContent = zone.reason;
    content.append(name, status, description, note);

    const choose = document.createElement("button");
    choose.className = "button button-secondary";
    choose.type = "button";
    choose.textContent = selectedZone && selectedZone.id === zone.id ? "Selected" : "Choose zone";
    choose.setAttribute("aria-pressed", String(Boolean(selectedZone && selectedZone.id === zone.id)));
    choose.addEventListener("click", () => {
      selectedZone = zone;
      updateSelectedZone();
      renderRecommendations(result);
      setMessage(document.querySelector("#driver-message"), "");
    });
    card.append(content, choose);
    recommendationsList.append(card);
  }
}

function renderOfficialZones(zoneList) {
  const container = document.querySelector("#official-zones");
  const select = document.querySelector("#observation-zone");
  const selectedId = select.value;
  container.replaceChildren();
  select.replaceChildren();

  for (const zone of zoneList) {
    const option = document.createElement("option");
    option.value = zone.id;
    option.textContent = `${zone.name} · capacity ${zone.capacity}`;
    select.append(option);

    const card = document.createElement("article");
    card.className = "official-zone-card";
    const title = document.createElement("h3");
    title.textContent = zone.name;
    const occupancy = document.createElement("p");
    occupancy.textContent = `${zone.currentOccupied} / ${zone.capacity} occupied now`;
    const forecast = document.createElement("p");
    forecast.textContent = `${zone.predictedVacant30Minutes} estimated spaces in 30 min`;
    const source = document.createElement("span");
    source.className = "status-pill is-demo";
    source.textContent = zone.dataSource;
    card.append(title, occupancy, forecast, source);
    container.append(card);
  }

  if (selectedId && zoneList.some((zone) => zone.id === selectedId)) {
    select.value = selectedId;
  }
  updateObservationLimit();
}

function invalidateRecommendations() {
  if (!selectedZone && recommendationsList.childElementCount === 0) {
    return;
  }
  selectedZone = null;
  recommendationsList.replaceChildren();
  updateSelectedZone();
  setMessage(document.querySelector("#recommend-message"), "Search preferences changed. Find options again before checkout.");
}

async function loadZones() {
  try {
    const result = await api("/api/zones");
    zones = result.zones;
    if (currentUser && currentUser.role === "official") {
      renderOfficialZones(zones);
    }
  } catch (error) {
    if (currentUser) {
      const target = currentUser.role === "official"
        ? document.querySelector("#observation-message")
        : document.querySelector("#recommend-message");
      setMessage(target, error.message);
    }
  }
}

function updateObservationLimit() {
  const zone = zones.find((candidate) => candidate.id === document.querySelector("#observation-zone").value);
  const occupiedInput = document.querySelector("#occupied-count");
  occupiedInput.max = zone ? String(zone.capacity) : "";
  occupiedInput.placeholder = zone ? `0–${zone.capacity}` : "";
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

hoursInput.addEventListener("change", updateTotal);
recommendForm.addEventListener("input", invalidateRecommendations);
recommendForm.addEventListener("change", invalidateRecommendations);

recommendForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setBusy(recommendForm, true);
  setMessage(document.querySelector("#recommend-message"), "");
  recommendationsList.replaceChildren();
  selectedZone = null;
  updateSelectedZone();

  try {
    const values = formValues(recommendForm);
    const budget = values.budget === "" ? null : Math.round(Number(values.budget) * 100);
    const result = await api("/api/recommendations", {
      method: "POST",
      body: JSON.stringify({
        destination: values.destination,
        hours: Number(values.hours),
        maxWalkingMinutes: Number(values.maxWalkingMinutes),
        maxBudgetCents: budget
      })
    });
    renderRecommendations(result);
    setMessage(
      document.querySelector("#recommend-message"),
      `${result.ranking} ${result.notice}`,
      true
    );
  } catch (error) {
    setMessage(document.querySelector("#recommend-message"), error.message);
  } finally {
    setBusy(recommendForm, false);
  }
});

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedZone) {
    setMessage(document.querySelector("#driver-message"), "Choose a suggested parking zone first.");
    return;
  }
  setMessage(document.querySelector("#driver-message"), "");
  setBusy(checkoutForm, true);
  try {
    const formData = formValues(checkoutForm);
    const result = await api("/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        plate: formData.plate,
        hours: Number(hoursInput.value),
        zoneId: selectedZone.id
      })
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
      `Simulated payment complete. Token ${session.token} for ${session.zoneName} is valid until ${formatDate(session.expiresAt)}.`,
      true
    );
    checkoutForm.reset();
    selectedZone = null;
    recommendationsList.replaceChildren();
    updateSelectedZone();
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
      const zone = document.createElement("p");
      zone.textContent = `Zone: ${result.session.zoneName || "Not recorded"}`;
      const expiry = document.createElement("p");
      expiry.textContent = `${result.valid ? "Valid" : "Expired"} ${result.valid ? "until" : "at"} ${formatDate(result.session.expiresAt)}`;
      lookupResult.append(token, zone, expiry);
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

document.querySelector("#observation-zone").addEventListener("change", updateObservationLimit);

document.querySelector("#observation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setBusy(form, true);
  try {
    const values = formValues(form);
    await api("/api/official/observations", {
      method: "POST",
      body: JSON.stringify({
        zoneId: values.zoneId,
        occupiedCount: Number(values.occupiedCount)
      })
    });
    setMessage(document.querySelector("#observation-message"), "Manual demo observation saved. Forecast estimates have been updated.", true);
    await loadZones();
  } catch (error) {
    setMessage(document.querySelector("#observation-message"), error.message);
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
    updateTotal();

    const result = await api("/api/me");
    if (result.user) {
      showApp(result.user);
    }
  } catch (error) {
    setMessage(authMessage, error.message);
  }
}

initialize();
