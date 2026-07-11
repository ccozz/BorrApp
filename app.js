const STORAGE_KEY = "borrapp01-v1";
const LEGACY_KEYS = ["remis-control-v2", "remis-control-v1"];
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_SHEETS = 20;
const MAX_IMPORT_ROWS = 20000;
const MAX_AMOUNT = 100000000;

const state = loadState();
const today = isoDate(new Date());
const initialDate = latestDateFromState(state) || today;

let selectedDateValue = initialDate;
let selectedMonthValue = initialDate.slice(0, 7);
let currentMode = "remis";
let editingEntryId = null;

const els = {
  tripForm: document.getElementById("trip-form"),
  dayForm: document.getElementById("day-form"),
  importFile: document.getElementById("import-file"),
  importStatus: document.getElementById("import-status"),
  preview: document.getElementById("tripPreview"),
  selectedDayLabel: document.getElementById("selectedDayLabel"),
  selectedDayProfit: document.getElementById("selectedDayProfit"),
  breakdownRemis: document.getElementById("breakdownRemis"),
  breakdownUber: document.getElementById("breakdownUber"),
  breakdownExpenses: document.getElementById("breakdownExpenses"),
  breakdownFuel: document.getElementById("breakdownFuel"),
  dayExpensesDialog: document.getElementById("day-expenses-dialog"),
  editDayExpensesBtn: document.getElementById("edit-day-expenses-btn"),
  cancelDayDialogBtn: document.getElementById("cancel-day-dialog"),
  dayScreenTitle: document.getElementById("day-screen-title"),
  tripsScreenTitle: document.getElementById("trips-screen-title"),
  monthFilter: document.getElementById("monthFilter"),
  selectedDate: document.getElementById("selectedDate"),
  tripsBody: document.getElementById("trips-body"),
  recordsBody: document.getElementById("records-body"),
  daySummaryDialog: document.getElementById("day-summary-dialog"),
  daySummaryDialogTitle: document.getElementById("day-summary-dialog-title"),
  summaryBreakdownRemis: document.getElementById("summaryBreakdownRemis"),
  summaryBreakdownUber: document.getElementById("summaryBreakdownUber"),
  summaryBreakdownExpenses: document.getElementById("summaryBreakdownExpenses"),
  summaryBreakdownFuel: document.getElementById("summaryBreakdownFuel"),
  summaryBreakdownProfit: document.getElementById("summaryBreakdownProfit"),
  closeDaySummaryDialogBtn: document.getElementById("close-day-summary-dialog"),
  tripMode: document.getElementById("tripMode"),
  tripDate: document.getElementById("tripDate"),
  tripCommissionRate: document.getElementById("tripCommissionRate"),
  tripAmount: document.getElementById("tripAmount"),
  tripAmountLabel: document.getElementById("tripAmountLabel"),
  tripNotes: document.getElementById("tripNotes"),
  commissionWrap: document.getElementById("commission-wrap"),
  amountWrap: document.getElementById("amount-wrap"),
  dayExpenses: document.getElementById("dayExpenses"),
  dayFuel: document.getElementById("dayFuel"),
  dayNotes: document.getElementById("dayNotes"),
  totalTrips: document.getElementById("totalTrips"),
  totalGross: document.getElementById("totalGross"),
  totalCommission: document.getElementById("totalCommission"),
  totalUber: document.getElementById("totalUber"),
  totalExpenses: document.getElementById("totalExpenses"),
  totalProfit: document.getElementById("totalProfit"),
  resetTrip: document.getElementById("reset-trip-btn"),
  resetDay: document.getElementById("reset-day-btn"),
  exportXlsx: document.getElementById("export-xlsx-btn"),
  exportCsv: document.getElementById("export-csv-btn"),
  modeButtons: document.querySelectorAll(".mode-btn"),
  screenButtons: document.querySelectorAll(".nav-btn"),
  screenPanels: document.querySelectorAll("[data-screen]"),
  expenseForm: document.getElementById("expense-form"),
  expenseDate: document.getElementById("expenseDate"),
  expenseType: document.getElementById("expenseType"),
  expenseOtherWrap: document.getElementById("expenseOtherWrap"),
  expenseDescription: document.getElementById("expenseDescription"),
  expenseAmount: document.getElementById("expenseAmount"),
  resetExpense: document.getElementById("reset-expense-btn"),
};

const money = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

els.tripDate.value = initialDate;
if (els.expenseDate) {
  els.expenseDate.value = initialDate;
}
els.monthFilter.value = selectedMonthValue;
els.selectedDate.value = selectedDateValue;
syncDayForm(selectedDateValue);
syncModeUi();
syncExpenseTypeUi();
setScreen("load");
updatePreview();
renderAll();

function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const key of LEGACY_KEYS) {
        raw = localStorage.getItem(key);
        if (raw) break;
      }
    }
    if (!raw) return { entries: [], dayExtras: [] };
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return legacyArrayToState(parsed);
    }

    if (parsed && typeof parsed === "object") {
      const entries = [];
      if (Array.isArray(parsed.entries)) {
        entries.push(...parsed.entries.map(normalizeEntry));
      } else if (Array.isArray(parsed.trips)) {
        entries.push(...parsed.trips.map((trip) => normalizeEntry({ ...trip, mode: trip.mode || "remis", amount: trip.amount ?? trip.gross })));
      }

      const dayExtras = [];
      if (Array.isArray(parsed.dayExtras)) {
        parsed.dayExtras.forEach((day) => {
          dayExtras.push(normalizeDayExtra(day));
          if (num(day.uber) > 0) {
            entries.push(
              normalizeEntry({
                id: uid(),
                date: day.date,
                mode: "uber",
                amount: num(day.uber),
                commissionRate: 0,
                notes: day.notes || "Migrado del sistema anterior",
                source: day.source || "legacy",
              }),
            );
          }
        });
      }

      return { entries, dayExtras };
    }
  } catch {
    // fall through
  }

  return { entries: [], dayExtras: [] };
}

function legacyArrayToState(records) {
  const entries = [];
  const dayExtras = [];

  records.forEach((record) => {
    const date = normalizeDate(record.date) || today;
    const amount = num(record.gross ?? record.agency ?? record.amount);
    entries.push(
      normalizeEntry({
        id: record.id || uid(),
        date,
        mode: "remis",
        amount,
        commissionRate: clampRate(record.commissionRate ?? calcRate(record)),
        notes: record.notes || "Migrado del sistema anterior",
        source: "legacy",
      }),
    );

    dayExtras.push(
      normalizeDayExtra({
        id: uid(),
        date,
        expenses: num(record.expenses),
        fuel: num(record.fuel),
        notes: record.notes || "Migrado del sistema anterior",
        source: "legacy",
      }),
    );

    if (num(record.uber) > 0) {
      entries.push(
        normalizeEntry({
          id: uid(),
          date,
          mode: "uber",
          amount: num(record.uber),
          commissionRate: 0,
          notes: "Migrado del sistema anterior",
          source: "legacy",
        }),
      );
    }
  });

  return { entries, dayExtras };
}

function calcRate(record) {
  const gross = num(record.gross ?? record.agency ?? record.amount);
  const commission = num(record.commission ?? record.agencyCommission);
  if (!gross) return 20;
  return (commission / gross) * 100;
}

function normalizeEntry(entry) {
  const mode = entry.mode === "uber" ? "uber" : "remis";
  return {
    id: String(entry.id || uid()).slice(0, 120),
    date: normalizeDate(entry.date) || today,
    mode,
    amount: clampAmount(entry.amount ?? entry.gross ?? entry.net),
    commissionRate: mode === "remis" ? clampRate(entry.commissionRate ?? 20) : 0,
    notes: String(entry.notes || "").trim().slice(0, 120),
    source: entry.source || "manual",
    importKey: typeof entry.importKey === "string" ? entry.importKey.slice(0, 240) : "",
  };
}

function normalizeDayExtra(day) {
  return {
    id: day.id || uid(),
    date: normalizeDate(day.date) || today,
    expenses: clampAmount(day.expenses),
    fuel: clampAmount(day.fuel),
    notes: String(day.notes || "").trim().slice(0, 120),
    source: day.source || "manual",
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("No se pudo guardar el estado", error);
    alert("No se pudo guardar. Liberá espacio en el navegador y descargá un respaldo.");
    return false;
  }
}

function num(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const text = String(value ?? "").trim().replace(",", ".");
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text)) return 0;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clampAmount(value) {
  return Math.min(Math.max(num(value), 0), MAX_AMOUNT);
}

function clampRate(value) {
  return Math.min(Math.max(num(value), 0), 100);
}

function uid() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isoDate(value) {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return "";
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, "0");
  const d = String(value.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeDate(value) {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? value : "";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return isoDate(parsed);
}

function excelSerialToDate(value) {
  const serial = Number(value);
  if (!Number.isFinite(serial)) return "";
  const ms = (serial - 25569) * 86400 * 1000;
  return isoDate(new Date(ms));
}

function formatMoney(value) {
  return money.format(Math.round(value || 0));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00`));
}

function computeEntry(entry) {
  if (entry.mode === "uber") {
    return {
      ...entry,
      amount: num(entry.amount),
      commissionRate: 0,
      commission: 0,
      net: num(entry.amount),
      displayAmount: num(entry.amount),
    };
  }

  const amount = num(entry.amount);
  const commissionRate = clampRate(entry.commissionRate);
  const commission = amount * (commissionRate / 100);
  const net = amount - commission;

  return {
    ...entry,
    amount,
    commissionRate,
    commission,
    net,
    displayAmount: amount,
  };
}

function getEntriesForDate(date) {
  return state.entries
    .filter((entry) => entry.date === date)
    .map(computeEntry)
    .sort((a, b) => `${a.mode}`.localeCompare(`${b.mode}`));
}

function getDayExtra(date) {
  const found = state.dayExtras.find((day) => day.date === date);
  return found ? normalizeDayExtra(found) : { id: "", date, expenses: 0, fuel: 0, notes: "" };
}

function getDailySummary(date) {
  const entries = getEntriesForDate(date);
  const day = getDayExtra(date);

  const remisGross = entries.filter((entry) => entry.mode === "remis").reduce((sum, entry) => sum + entry.displayAmount, 0);
  const remisCommission = entries.filter((entry) => entry.mode === "remis").reduce((sum, entry) => sum + entry.commission, 0);
  const remisNet = entries.filter((entry) => entry.mode === "remis").reduce((sum, entry) => sum + entry.net, 0);
  const uberNet = entries.filter((entry) => entry.mode === "uber").reduce((sum, entry) => sum + entry.net, 0);
  const profit = remisNet + uberNet - day.expenses - day.fuel;

  return {
    date,
    entries,
    remisGross,
    remisCommission,
    remisNet,
    uberNet,
    expenses: day.expenses,
    fuel: day.fuel,
    profit,
    notes: day.notes,
  };
}

function getMonthDates(month) {
  const dates = new Set();
  state.entries.forEach((entry) => {
    if (entry.date.startsWith(month)) dates.add(entry.date);
  });
  state.dayExtras.forEach((day) => {
    if (day.date.startsWith(month)) dates.add(day.date);
  });
  return [...dates].sort();
}

function latestDateFromState(currentState) {
  const dates = [
    ...currentState.entries.map((item) => item.date),
    ...currentState.dayExtras.map((item) => item.date),
  ];
  return dates.sort().at(-1) || "";
}

function syncDayForm(date) {
  const day = getDayExtra(date);
  els.dayExpenses.value = day.expenses || "";
  els.dayFuel.value = day.fuel || "";
  els.dayNotes.value = day.notes || "";
}

function syncModeUi() {
  els.tripMode.value = currentMode;
  els.modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === currentMode);
  });

  els.tripAmountLabel.textContent = currentMode === "uber" ? "Neto" : "Bruto";
  els.commissionWrap.classList.toggle("is-hidden", currentMode === "uber");
  els.tripCommissionRate.required = currentMode === "remis";
  els.amountWrap.querySelector("input").placeholder = currentMode === "uber" ? "0 neto" : "0 bruto";
}

function updatePreview() {
  const amount = num(els.tripAmount.value);
  if (currentMode === "uber") {
    els.preview.textContent = `Neto Uber: ${formatMoney(amount)}`;
    return;
  }

  const commissionRate = clampRate(els.tripCommissionRate.value);
  const commission = amount * (commissionRate / 100);
  const net = amount - commission;
  els.preview.textContent = `Comisión: ${formatMoney(commission)} · Neto: ${formatMoney(net)}`;
}

function setMode(mode) {
  currentMode = mode === "uber" ? "uber" : "remis";
  syncModeUi();
  updatePreview();
}

function setScreen(screen) {
  els.screenButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.screen === screen);
  });
  els.screenPanels.forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.screen === screen);
  });
}

function resetTripForm() {
  editingEntryId = null;
  els.tripForm.reset();
  els.tripDate.value = selectedDateValue;
  els.tripCommissionRate.value = 20;
  setMode("remis");
  updatePreview();
}

function upsertEntry(formEntry) {
  if (!normalizeDate(formEntry.date)) {
    alert("Elegí una fecha válida.");
    return;
  }
  if (num(formEntry.amount) < 0 || num(formEntry.amount) > MAX_AMOUNT) {
    alert("El importe debe estar entre 0 y 100.000.000.");
    return;
  }
  if (formEntry.mode === "remis" && (num(formEntry.commissionRate) < 0 || num(formEntry.commissionRate) > 100)) {
    alert("La comisión debe estar entre 0% y 100%.");
    return;
  }
  const entry = normalizeEntry(formEntry);
  if (editingEntryId) {
    state.entries = state.entries.map((item) =>
      item.id === editingEntryId ? { ...entry, id: editingEntryId, importKey: item.importKey || "" } : item,
    );
  } else {
    state.entries.unshift({ ...entry, id: uid() });
  }

  state.entries.sort((a, b) => `${b.date}`.localeCompare(`${a.date}`));
  saveState();
  editingEntryId = null;
  renderAll();
  resetTripForm();
}

function upsertDayExtra(formDay) {
  if (!normalizeDate(formDay.date)) {
    alert("Elegí una fecha válida.");
    return;
  }
  if ([formDay.expenses, formDay.fuel].some((value) => num(value) < 0 || num(value) > MAX_AMOUNT)) {
    alert("Los gastos deben estar entre 0 y 100.000.000.");
    return;
  }
  const day = normalizeDayExtra(formDay);
  const index = state.dayExtras.findIndex((item) => item.date === day.date);
  if (index >= 0) {
    state.dayExtras[index] = { ...state.dayExtras[index], ...day, id: state.dayExtras[index].id };
  } else {
    state.dayExtras.unshift({ ...day, id: uid() });
  }

  state.dayExtras.sort((a, b) => `${b.date}`.localeCompare(`${a.date}`));
  if (!saveState()) return false;
  renderAll();
  return true;
}

function deleteEntry(id) {
  state.entries = state.entries.filter((entry) => entry.id !== id);
  saveState();
  renderAll();
}

function editEntry(id) {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) return;

  editingEntryId = id;
  setMode(entry.mode);
  els.tripDate.value = entry.date;
  els.tripAmount.value = entry.amount;
  els.tripCommissionRate.value = entry.mode === "remis" ? entry.commissionRate : 20;
  els.tripNotes.value = entry.notes || "";
  selectedDateValue = entry.date;
  els.selectedDate.value = selectedDateValue;
  syncDayForm(selectedDateValue);
  updatePreview();
}

function renderSelectedDay() {
  const day = getDailySummary(selectedDateValue);

  els.selectedDayLabel.textContent = formatDate(day.date);
  if (els.dayScreenTitle) {
    els.dayScreenTitle.textContent = `Fecha activa: ${formatDate(day.date)}`;
  }
  if (els.tripsScreenTitle) {
    els.tripsScreenTitle.textContent = `Fecha activa: ${formatDate(day.date)}`;
  }
  els.selectedDayProfit.textContent = formatMoney(day.profit);
  els.breakdownRemis.textContent = formatMoney(day.remisNet);
  els.breakdownUber.textContent = formatMoney(day.uberNet);
  els.breakdownExpenses.textContent = formatMoney(day.expenses);
  els.breakdownFuel.textContent = formatMoney(day.fuel);

  els.tripsBody.innerHTML = "";
  day.entries.forEach((entry) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td data-label="Fecha">${formatDate(entry.date)}</td>
      <td data-label="Tipo">${entry.mode === "uber" ? "Uber" : "Remis"}</td>
      <td data-label="Monto">${formatMoney(entry.displayAmount)}</td>
      <td data-label="Comisión">${formatMoney(entry.commission)}</td>
      <td data-label="Neto">${formatMoney(entry.net)}</td>
      <td data-label="Nota">${escapeHtml(entry.notes || "")}</td>
      <td>
        <div class="row-actions">
          <button class="edit" data-action="edit-entry" data-id="${escapeHtml(entry.id)}">Editar</button>
          <button class="delete" data-action="delete-entry" data-id="${escapeHtml(entry.id)}">Borrar</button>
        </div>
      </td>
    `;
    els.tripsBody.appendChild(tr);
  });
}

function renderMonthSummary() {
  const days = getMonthDates(selectedMonthValue).map((date) => getDailySummary(date));
  const totalsMonth = days.reduce(
    (acc, day) => {
      acc.trips += day.entries.length;
      acc.gross += day.remisGross;
      acc.commission += day.remisCommission;
      acc.uber += day.uberNet;
      acc.expenses += day.expenses + day.fuel;
      acc.profit += day.profit;
      return acc;
    },
    { trips: 0, gross: 0, commission: 0, uber: 0, expenses: 0, profit: 0 },
  );

  els.totalTrips.textContent = String(totalsMonth.trips);
  els.totalGross.textContent = formatMoney(totalsMonth.gross);
  els.totalCommission.textContent = formatMoney(totalsMonth.commission);
  els.totalUber.textContent = formatMoney(totalsMonth.uber);
  els.totalExpenses.textContent = formatMoney(totalsMonth.expenses);
  els.totalProfit.textContent = formatMoney(totalsMonth.profit);

  els.recordsBody.innerHTML = "";

  days.forEach((day) => {
    const tableRow = document.createElement("tr");
    tableRow.innerHTML = `
      <td class="px-3 py-2">${formatDate(day.date)}</td>
      <td class="px-3 py-2">${day.entries.length}</td>
      <td class="px-3 py-2">${formatMoney(day.remisGross)}</td>
      <td class="px-3 py-2">${formatMoney(day.uberNet)}</td>
      <td class="px-3 py-2">${formatMoney(day.expenses)}</td>
      <td class="px-3 py-2">${formatMoney(day.fuel)}</td>
      <td class="px-3 py-2 ${day.profit < 0 ? "negative" : "positive"}">${formatMoney(day.profit)}</td>
      <td class="px-3 py-2 text-right">
        <button type="button" class="ghost inline-flex min-h-0 items-center justify-center p-2" data-action="show-day-summary" data-date="${day.date}" aria-label="Ver detalle del ${formatDate(day.date)}">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </td>
    `;
    els.recordsBody.appendChild(tableRow);
  });
}

function renderAll() {
  renderSelectedDay();
  renderMonthSummary();
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

els.modeButtons.forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

els.screenButtons.forEach((button) => {
  button.addEventListener("click", () => setScreen(button.dataset.screen));
});

els.tripForm.addEventListener("submit", (event) => {
  event.preventDefault();
  upsertEntry({
    id: editingEntryId || uid(),
    date: els.tripDate.value,
    mode: currentMode,
    amount: els.tripAmount.value,
    commissionRate: els.tripCommissionRate.value || 20,
    notes: els.tripNotes.value,
  });
});

els.dayForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const saved = upsertDayExtra({
    date: selectedDateValue,
    expenses: els.dayExpenses.value,
    fuel: els.dayFuel.value,
    notes: els.dayNotes.value,
  });
  if (saved) els.dayExpensesDialog.close();
});

function syncExpenseTypeUi() {
  const isOther = els.expenseType.value === "otros";
  els.expenseOtherWrap.classList.toggle("is-hidden", !isOther);
  els.expenseDescription.required = isOther;
}

function resetExpenseForm() {
  els.expenseForm.reset();
  els.expenseDate.value = selectedDateValue;
  syncExpenseTypeUi();
}

els.expenseType.addEventListener("change", syncExpenseTypeUi);

els.expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const date = normalizeDate(els.expenseDate.value);
  const amount = num(els.expenseAmount.value);
  const type = els.expenseType.value;
  const description = els.expenseDescription.value.trim();

  if (!date || amount <= 0 || amount > MAX_AMOUNT) {
    alert("Ingresá una fecha y un importe mayor a cero.");
    return;
  }
  if (type === "otros" && !description) {
    alert("Agregá una descripción para el gasto.");
    return;
  }

  const current = getDayExtra(date);
  const isFuel = type === "gas" || type === "nafta";
  const label = type === "otros" ? description : type === "nafta" ? "Nafta" : "Gas";
  const note = [current.notes, `${label}: ${formatMoney(amount)}`].filter(Boolean).join(" | ").slice(0, 120);
  upsertDayExtra({
    date,
    expenses: current.expenses + (isFuel ? 0 : amount),
    fuel: current.fuel + (isFuel ? amount : 0),
    notes: note,
  });
  selectedDateValue = date;
  els.selectedDate.value = date;
  els.tripDate.value = date;
  resetExpenseForm();
});

els.resetTrip.addEventListener("click", resetTripForm);

els.resetDay.addEventListener("click", () => {
  syncDayForm(selectedDateValue);
});

els.editDayExpensesBtn.addEventListener("click", () => {
  syncDayForm(selectedDateValue);
  els.dayExpensesDialog.showModal();
});

els.cancelDayDialogBtn.addEventListener("click", () => {
  els.dayExpensesDialog.close();
});

els.resetExpense.addEventListener("click", resetExpenseForm);

els.monthFilter.addEventListener("change", () => {
  selectedMonthValue = els.monthFilter.value;
  renderMonthSummary();
});

els.selectedDate.addEventListener("change", () => {
  selectedDateValue = els.selectedDate.value || today;
  els.tripDate.value = selectedDateValue;
  els.expenseDate.value = selectedDateValue;
  syncDayForm(selectedDateValue);
  renderSelectedDay();
});

[els.tripAmount, els.tripCommissionRate, els.tripNotes].forEach((input) => {
  input.addEventListener("input", updatePreview);
});

els.tripDate.addEventListener("change", () => {
  selectedDateValue = els.tripDate.value || today;
  els.selectedDate.value = selectedDateValue;
  els.expenseDate.value = selectedDateValue;
  syncDayForm(selectedDateValue);
  renderAll();
});

els.tripsBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;
  if (action === "edit-entry") {
    editEntry(id);
    return;
  }

  if (action === "delete-entry" && confirm("¿Borrar este viaje?")) {
    deleteEntry(id);
  }
});

els.recordsBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, date } = button.dataset;
  if (action === "show-day-summary") {
    const day = getDailySummary(date);
    els.daySummaryDialogTitle.textContent = formatDate(day.date);
    els.summaryBreakdownRemis.textContent = formatMoney(day.remisNet);
    els.summaryBreakdownUber.textContent = formatMoney(day.uberNet);
    els.summaryBreakdownExpenses.textContent = formatMoney(day.expenses);
    els.summaryBreakdownFuel.textContent = formatMoney(day.fuel);
    els.summaryBreakdownProfit.textContent = formatMoney(day.profit);
    els.daySummaryDialog.showModal();
  }
});

els.closeDaySummaryDialogBtn.addEventListener("click", () => {
  els.daySummaryDialog.close();
});

els.importFile.addEventListener("change", async () => {
  const file = els.importFile.files?.[0];
  if (!file) return;

  if (!window.XLSX) {
    els.importStatus.textContent = "No se pudo cargar la librería de Excel.";
    return;
  }

  if (!/\.(xlsx|xls)$/i.test(file.name) || file.size > MAX_IMPORT_BYTES) {
    els.importStatus.textContent = "Elegí un Excel .xls o .xlsx de hasta 5 MB.";
    els.importFile.value = "";
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const workbook = window.XLSX.read(buffer, { type: "array" });
    const imported = importWorkbook(workbook);

    const existingImportKeys = new Set(state.entries.map((entry) => entry.importKey).filter(Boolean));
    const newEntries = imported.entries.filter((entry) => !existingImportKeys.has(entry.importKey));
    const mergedDays = mergeImportedDayExtras(imported.dayExtras, state.dayExtras);
    state.entries = [...newEntries, ...state.entries];
    state.dayExtras = mergedDays.days;
    saveState();

    const duplicateTrips = imported.entries.length - newEntries.length;
    els.importStatus.textContent = `Importado: ${newEntries.length} viajes y ${mergedDays.added} días. Omitidos: ${duplicateTrips} viajes repetidos y ${mergedDays.skipped} días existentes.`;

    const lastDate = latestDateFromState(state);
    if (lastDate) {
      selectedDateValue = lastDate;
      selectedMonthValue = lastDate.slice(0, 7);
      els.selectedDate.value = lastDate;
      els.monthFilter.value = selectedMonthValue;
      els.tripDate.value = lastDate;
      syncDayForm(lastDate);
    }

    renderAll();
  } catch (error) {
    console.error(error);
    els.importStatus.textContent = "No se pudo importar el archivo Excel.";
  } finally {
    els.importFile.value = "";
  }
});

els.exportXlsx.addEventListener("click", () => {
  if (!window.XLSX) {
    alert("La librería XLSX no está disponible en este momento.");
    return;
  }

  const workbook = buildExportWorkbook();
  const data = window.XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  downloadBlob(
    new Blob([data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `borrapp01-${today}.xlsx`,
  );
});

els.exportCsv.addEventListener("click", () => {
  const csv = buildSummaryCsv();
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `resumen-diario-${today}.csv`);
});

function mergeImportedDayExtras(source, target) {
  const dates = new Set(target.map((item) => item.date));
  const additions = [];
  source.forEach((day) => {
    if (dates.has(day.date)) return;
    dates.add(day.date);
    additions.push(day);
  });
  return {
    days: [...additions, ...target].sort((a, b) => `${b.date}`.localeCompare(`${a.date}`)),
    added: additions.length,
    skipped: source.length - additions.length,
  };
}

function importWorkbook(workbook) {
  const entries = [];
  const dayExtras = [];
  let rowCount = 0;

  if (workbook.SheetNames.length > MAX_IMPORT_SHEETS) {
    throw new Error("El archivo tiene demasiadas hojas.");
  }

  workbook.SheetNames.forEach((sheetName) => {
    if (!/^\d{4}$/.test(sheetName)) return;
    const year = Number(sheetName);
    const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
      header: 1,
      defval: "",
      blankrows: false,
    });

    rows.forEach((row, rowIndex) => {
      rowCount += 1;
      if (rowCount > MAX_IMPORT_ROWS) throw new Error("El archivo tiene demasiadas filas.");
      const date = excelSerialToDate(row[0]);
      if (!date) return;

      const imported = parseLegacyRow(year, row);
      if (!imported) return;
      if (imported.gross === 0 && imported.uber === 0 && imported.expenses === 0 && imported.fuel === 0) return;

      entries.push(
        normalizeEntry({
          id: uid(),
          date,
          mode: "remis",
          amount: imported.gross,
          commissionRate: imported.commissionRate,
          notes: `Importado de ${sheetName}`,
          source: "imported",
          importKey: `${sheetName}:${rowIndex}:${date}:remis`,
        }),
      );

      dayExtras.push(
        normalizeDayExtra({
          id: uid(),
          date,
          expenses: imported.expenses,
          fuel: imported.fuel,
          notes: `Importado de ${sheetName}`,
          source: "imported",
        }),
      );

      if (imported.uber > 0) {
        entries.push(
          normalizeEntry({
            id: uid(),
            date,
            mode: "uber",
            amount: imported.uber,
            commissionRate: 0,
            notes: `Importado de ${sheetName}`,
            source: "imported",
            importKey: `${sheetName}:${rowIndex}:${date}:uber`,
          }),
        );
      }
    });
  });

  return { entries, dayExtras };
}

function parseLegacyRow(year, row) {
  if (year >= 2026) {
    const gross = num(row[1]);
    const commission = num(row[2]);
    return {
      gross,
      commissionRate: gross ? (commission / gross) * 100 : 20,
      uber: num(row[4]),
      expenses: num(row[5]),
      fuel: num(row[6]),
    };
  }

  if (year === 2025) {
    const gross = num(row[1]);
    const commission = num(row[3]);
    return {
      gross,
      commissionRate: gross ? (commission / gross) * 100 : 20,
      uber: 0,
      expenses: num(row[5]),
      fuel: num(row[6]),
    };
  }

  if (year >= 2021 && year <= 2024) {
    const gross = num(row[1]);
    const commission = num(row[2]);
    return {
      gross,
      commissionRate: gross ? (commission / gross) * 100 : 20,
      uber: 0,
      expenses: num(row[3]),
      fuel: num(row[4]),
    };
  }

  return null;
}

function buildExportWorkbook() {
  const entriesSheet = state.entries.map(computeEntry).map((entry) => ({
    Fecha: entry.date,
    Tipo: entry.mode,
    Monto: entry.displayAmount,
    "Comisión %": entry.commissionRate,
    Comisión: entry.commission,
    Neto: entry.net,
    Nota: entry.notes,
    Fuente: entry.source,
  }));

  const daysSheet = state.dayExtras.map(normalizeDayExtra).map((day) => {
    const summary = getDailySummary(day.date);
    return {
      Fecha: day.date,
      Viajes: summary.entries.length,
      "Remis bruto": summary.remisGross,
      Uber: summary.uberNet,
      Gastos: summary.expenses,
      Gas: summary.fuel,
      Ganancia: summary.profit,
      Nota: day.notes,
      Fuente: day.source,
    };
  });

  const monthlySheet = getMonthDates(selectedMonthValue).map((date) => {
    const summary = getDailySummary(date);
    return {
      Fecha: summary.date,
      Viajes: summary.entries.length,
      "Remis bruto": summary.remisGross,
      Uber: summary.uberNet,
      Gastos: summary.expenses,
      Gas: summary.fuel,
      Ganancia: summary.profit,
    };
  });

  const workbook = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet(entriesSheet), "Viajes");
  window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet(daysSheet), "Dias");
  window.XLSX.utils.book_append_sheet(workbook, window.XLSX.utils.json_to_sheet(monthlySheet), "Resumen");
  return workbook;
}

function buildSummaryCsv() {
  const rows = ["Fecha,Viajes,RemisBruto,Uber,Gastos,Gas,Ganancia"];
  getMonthDates(selectedMonthValue).forEach((date) => {
    const summary = getDailySummary(date);
    rows.push([
      summary.date,
      summary.entries.length,
      summary.remisGross,
      summary.uberNet,
      summary.expenses,
      summary.fuel,
      summary.profit,
    ].join(","));
  });
  return rows.join("\n");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Registro del service worker: habilita apertura offline e instalación como
// app en Android. Requiere HTTPS (o localhost) — no funciona sobre file://.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("No se pudo registrar el service worker", error);
    });
  });
}
