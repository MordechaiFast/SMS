import { zmanim } from "./zmanim.js";

const MGA_TWILIGHT_VALUE = "19.75";
const COMPACT_ZMANIM = new Set([
  "עלות השחר",
  "משיכיר",
  "הנץ החמה המישורי",
  "סוף זמן קריאת שמע",
  "סוף זמן תפילה",
  "חצות היום",
  "מנחה גדולה",
  "פלג המנחה",
  "שקיעת החמה המישורי",
  "צאת הכוכבים",
  "צאת שבת",
]);
const DEFAULT_SETTINGS = {
  bySunPosition: true,
  graMga: "GRA",
  showAllZmanim: true,
  twilightAngles: {
    alot: 16.02,
    misheyakir: 10.2,
    tzeit: 4.61,
    shabbat: 8.5,
  },
};

let twilightMemory = null;
let onChange = () => {};

// The root app owns the shared location and date controls.
export function initializeZmanim(onSettingsChange) {
  onChange = onSettingsChange;
  initializeSettings(loadSettings());

  document.querySelectorAll("#zmanim-settings input, #zmanim-settings select").forEach((control) => {
    control.addEventListener("change", () => {
      applyMgaTwilightLock();
      persistSettings();
      onChange();
    });
  });
  document.getElementById("zmanim-toggle").addEventListener("click", () => {
    setZmanimToggle(!getCurrentSettings().showAllZmanim);
    persistSettings();
    onChange();
  });
}

function initializeSettings(settings) {
  document.getElementById("setting-sun-position").checked = settings.bySunPosition;
  document.querySelector(`input[name="gra-mga"][value="${settings.graMga}"]`).checked = true;
  document.getElementById("setting-alot").value = String(settings.twilightAngles.alot);
  document.getElementById("setting-misheyakir").value =
    String(settings.twilightAngles.misheyakir);
  document.getElementById("setting-tzeit").value = String(settings.twilightAngles.tzeit);
  document.getElementById("setting-shabbat").value = String(settings.twilightAngles.shabbat);
  setZmanimToggle(settings.showAllZmanim);
  applyMgaTwilightLock();
}

function loadSettings() {
  try {
    const cache = localStorage.getItem("zmanimSettings");
    if (cache) {
      const settings = JSON.parse(cache);
      if (settings && typeof settings === "object") {
        return {
          ...DEFAULT_SETTINGS,
          ...settings,
          graMga: ["GRA", "MGA", "MGA2"].includes(settings.graMga)
            ? settings.graMga
            : DEFAULT_SETTINGS.graMga,
          twilightAngles: {
            ...DEFAULT_SETTINGS.twilightAngles,
            ...(settings.twilightAngles || {}),
          },
        };
      }
    }
  } catch {
    // Invalid or unavailable saved settings fall back to the page defaults.
  }
  return { ...DEFAULT_SETTINGS, twilightAngles: { ...DEFAULT_SETTINGS.twilightAngles } };
}

function applyMgaTwilightLock() {
  const selectedMethod = document.querySelector('input[name="gra-mga"]:checked')?.value;
  const alot = document.getElementById("setting-alot");
  const shabbat = document.getElementById("setting-shabbat");

  if (selectedMethod === "MGA") {
    if (twilightMemory === null) {
      twilightMemory = { alot: alot.value, shabbat: shabbat.value };
    }
    alot.value = MGA_TWILIGHT_VALUE;
    shabbat.value = MGA_TWILIGHT_VALUE;
    alot.disabled = true;
    shabbat.disabled = true;
  } else {
    if (twilightMemory !== null) {
      alot.value = twilightMemory.alot;
      shabbat.value = twilightMemory.shabbat;
    }
    alot.disabled = false;
    shabbat.disabled = false;
    twilightMemory = null;
  }
}

function getCurrentSettings() {
  return {
    bySunPosition: document.getElementById("setting-sun-position").checked,
    graMga: document.querySelector('input[name="gra-mga"]:checked').value,
    showAllZmanim: document.getElementById("zmanim-toggle").dataset.mode !== "compact",
    twilightAngles: {
      alot: Number(document.getElementById("setting-alot").value),
      misheyakir: Number(document.getElementById("setting-misheyakir").value),
      tzeit: Number(document.getElementById("setting-tzeit").value),
      shabbat: Number(document.getElementById("setting-shabbat").value),
    },
  };
}

function persistSettings() {
  try {
    localStorage.setItem("zmanimSettings", JSON.stringify(getCurrentSettings()));
  } catch {
    // The current session can continue without saved settings.
  }
}

function setZmanimToggle(showAllZmanim) {
  const button = document.getElementById("zmanim-toggle");
  button.dataset.mode = showAllZmanim ? "full" : "compact";
  button.textContent = showAllZmanim ? "Fewer zmanim" : "All zmanim";
}

export function renderZmanim(dateLocation, dateStr) {
  const settings = getCurrentSettings();
  const visibleZmanim = settings.showAllZmanim
    ? Object.keys(zmanim)
    : Object.keys(zmanim).filter((zman) => COMPACT_ZMANIM.has(zman));
  const body = document.getElementById("zmanim-body");
  body.replaceChildren();

  for (const zman of visibleZmanim) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    nameCell.textContent = zman;
    const timeCell = document.createElement("td");
    timeCell.dir = "ltr";
    timeCell.textContent = zmanim[zman](dateStr, dateLocation, settings);
    row.append(nameCell, timeCell);
    body.appendChild(row);
  }
}
