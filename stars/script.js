import {
  currentTimeStr,
  degMin,
  directionStr,
  sunRiseSet,
} from "./computations.js";
import listVisibleStars from "./listStars.js";

let stars = [];
let translations = [];
let onChange = () => {};
const DEFAULT_SETTINGS = {
  mornEve: true,
  atmosphericExtinction: 0.7,
  maxDistance: 7.5,
  showAllStars: true,
};

export async function initializeStars(onSettingsChange) {
  onChange = onSettingsChange;
  initializeSettings(loadSettings());

  document.getElementById("list-toggle").addEventListener("click", () => {
    setListToggle(!getCurrentSettings().showAllStars);
    persistSettings();
    onChange();
  });

  document.querySelectorAll("#stars-settings input, #stars-settings select").forEach((control) => {
    control.addEventListener("change", () => {
      persistSettings();
      onChange();
    });
  });

  const [starsResponse, translationsResponse] = await Promise.all([
    fetch("./stars/stars.json"),
    fetch("./stars/translations.json"),
  ]);
  if (!starsResponse.ok) throw new Error("Unable to load star catalog");
  if (!translationsResponse.ok) throw new Error("Unable to load translations");
  stars = await starsResponse.json();
  translations = await translationsResponse.json();
}

function initializeSettings(settings) {
  document.getElementById("atmospheric-extinction").value =
    settings.atmosphericExtinction ?? 0.7;
  document.querySelector(
    `input[name="morn-eve"][value="${settings.mornEve ? "evening" : "morning"}"]`
  ).checked = true;
  document.getElementById("max-distance").value = String(settings.maxDistance ?? 7.5);
  setListToggle(settings.showAllStars ?? true);
}

function loadSettings() {
  try {
    const cache = localStorage.getItem("settings");
    if (cache) {
      const settings = JSON.parse(cache);
      if (settings && typeof settings === "object") {
        return { ...DEFAULT_SETTINGS, ...settings };
      }
    }
  } catch {
    // Invalid or unavailable saved settings fall back to the page defaults.
  }
  return { ...DEFAULT_SETTINGS };
}

function getCurrentSettings() {
  return {
    mornEve: document.querySelector('input[name="morn-eve"]:checked').value === "evening",
    atmosphericExtinction: Number(document.getElementById("atmospheric-extinction").value),
    maxDistance: Number(document.getElementById("max-distance").value),
    showAllStars: document.getElementById("list-toggle").dataset.mode !== "compact",
    step: 5,
  };
}

function persistSettings() {
  try {
    localStorage.setItem("settings", JSON.stringify(getCurrentSettings()));
  } catch {
    // The current session can continue without saved settings.
  }
}

function setListToggle(showAllStars) {
  const button = document.getElementById("list-toggle");
  button.dataset.mode = showAllStars ? "full" : "compact";
  button.textContent = showAllStars ? "Fewer stars" : "All stars";
}

export function renderStars(cityData, dateStr) {
  const settings = getCurrentSettings();
  document.getElementById("sunset-label").textContent =
    settings.mornEve ? "Sunset" : "Sunrise";
  document.getElementById("card-sunset").textContent =
    sunRiseSet(dateStr, cityData, settings.mornEve);

  const result = listVisibleStars(dateStr, cityData, stars, translations, settings);
  const visibleBody = document.getElementById("visible-stars-body");
  visibleBody.replaceChildren();
  let count = 0;
  for (const [designation, data] of result.visibleList) {
    count += data.type !== "planet" && data.name !== "Sirius" ? 1 : 0;
    if (count === 7 && !settings.showAllStars) break;

    const row = document.createElement("tr");
    appendCells(row, [
      degMin(data.solarDepression),
      currentTimeStr(cityData.timezone, data.time),
      `${data.type === "planet" ? "🪐 " : designation}`,
      `${degMin(data.starPos.azimuth)} ${directionStr(data.starPos.azimuth)}`,
      degMin(data.starPos.altitude),
      data.name,
    ]);
    row.cells[2].setAttribute("translate", "no");
    visibleBody.appendChild(row);
  }

  const closeBody = document.getElementById("close-stars-body");
  closeBody.replaceChildren();
  count = 0;
  for (const group of result.closeGroups) {
    count += 1;
    if (count === 4 && !settings.showAllStars) break;
    const row = document.createElement("tr");
    appendCells(row, [
      degMin(group.solarDepression),
      currentTimeStr(cityData.timezone, group.time),
      group.stars[0].des,
      group.stars[1].des,
      group.stars[2].des,
    ]);
    for (const cell of [...row.cells].slice(2)) cell.setAttribute("translate", "no");
    closeBody.appendChild(row);
  }
}

function appendCells(row, values) {
  for (const value of values) {
    const cell = document.createElement("td");
    cell.textContent = String(value);
    row.appendChild(cell);
  }
}
