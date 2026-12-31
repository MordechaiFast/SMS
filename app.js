import {
  currentDateInTimeZone,
  currentTimeStr,
  fullCityName,
  fullDate,
  formatOffset,
  hebrewDate,
  latStr,
  longStr,
  timeZoneStr,
  greatCircleDirection,
} from "./zmanim/computations.js";
import { initializeStars, renderStars } from "./stars/script.js";
import { initializeZmanim, renderZmanim } from "./zmanim/feature.js";

const MIKDASH_LAT = 31.7780;
const MIKDASH_LON = 35.2353;

let currentCityData = null;
let currentTimeTimer = null;
let starsReady = false;
let zmanimReady = false;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js")
    .then((registration) => {
      console.log("Service Worker registered with scope:", registration.scope);
    })
    .catch((error) => {
      console.error("Service Worker registration failed:", error);
    });
}

document.addEventListener("DOMContentLoaded", initialize);

async function initialize() {
  document.getElementById("city").value = loadCity();
  document.getElementById("date").value = localDateString();

  document.getElementById("input-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await findCity();
  });
  document.getElementById("coords-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await findLocation();
  });
  document.getElementById("date").addEventListener("change", render);

  const currentLocationSection = document.getElementById("current-location");
  if (!navigator.geolocation) {
    currentLocationSection.hidden = true;
  } else {
    document.getElementById("current-location-btn").addEventListener("click", () => {
      clearError();
      navigator.geolocation.getCurrentPosition(
        (position) => {
          document.getElementById("lat").value = String(position.coords.latitude);
          document.getElementById("lon").value = String(position.coords.longitude);
          document.getElementById("coords-form").requestSubmit();
        },
        (error) => showError(error.message || "Unable to retrieve current location."),
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
      );
    });
  }

  initializeTabs();

  try {
    await initializeStars(render);
    starsReady = true;
    render();
  } catch (error) {
    showError(error.message || String(error));
  }

  try {
    initializeZmanim(render);
    zmanimReady = true;
    render();
  } catch (error) {
    showError(error.message || String(error));
  }

  document.getElementById("input-form").requestSubmit();
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function initializeTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const selectTab = (tab) => {
    const selectedId = tab.id;
    const starsSelected = selectedId === "stars-tab";
    for (const item of tabs) {
      const selected = item.id === selectedId;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute("aria-controls")).hidden = !selected;
    }
    document.getElementById("list-toggle").hidden = !starsSelected;
    document.getElementById("zmanim-toggle").hidden = starsSelected;
    document.getElementById("stars-settings").hidden = !starsSelected;
    document.getElementById("zmanim-settings").hidden = starsSelected;
    try {
      localStorage.setItem("lastTab", selectedId);
    } catch {
      // The current session can continue without remembering the selected tab.
    }
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      selectTab(tab);
      const hash = tab.id === "stars-tab" ? "#stars" : "#zmanim";
      if (location.hash !== hash) history.replaceState(null, "", hash);
    });
    tab.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(tab);
      let nextIndex;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      tabs[nextIndex].focus();
      tabs[nextIndex].click();
    });
  }

  const hashTab = {
    "#stars": "stars-tab",
    "#zmanim": "zmanim-tab",
  }[location.hash];
  const initialTab = hashTab || loadLastTab() || "stars-tab";
  selectTab(document.getElementById(initialTab));
}

function loadLastTab() {
  try {
    const tab = localStorage.getItem("lastTab");
    return tab === "stars-tab" || tab === "zmanim-tab" ? tab : null;
  } catch {
    return null;
  }
}

function showError(message) {
  document.getElementById("error").textContent = message;
}

function clearError() {
  document.getElementById("error").textContent = "";
}

function loadCity() {
  try {
    return localStorage.getItem("lastCity") || "";
  } catch {
    return "";
  }
}

function persistCity(city) {
  try {
    localStorage.setItem("lastCity", city);
  } catch {
    // The current session can continue without saved location preferences.
  }
}

function loadCityData(city) {
  const cached = localStorage.getItem(`geoData_${city.toLowerCase()}`);
  if (cached !== null) {
    const data = JSON.parse(cached);
    if (data) return data;
  }
  throw new Error("No cached location data");
}

function persistCityData(cityData, city = cityData.name) {
  try {
    localStorage.setItem(`geoData_${city.toLowerCase()}`, JSON.stringify(cityData));
  } catch {
    // The current session can continue without cached location data.
  }
}

async function findCity() {
  clearError();
  const city = document.getElementById("city").value.trim();
  if (!city) {
    currentCityData = {
      name: "",
      lat: MIKDASH_LAT,
      lon: MIKDASH_LON,
      timezone: "Asia/Jerusalem",
      country: "IL",
      local_names: { he: "בית המקדש" },
    };
    render();
    return;
  }

  try {
    currentCityData = loadCityData(city);
  } catch {
    try {
      currentCityData = await getCityData(city);
      persistCityData(currentCityData, currentCityData.name);
    } catch (error) {
      currentCityData = null;
      showError(error.message || String(error));
      return;
    }
  }
  persistCity(city);
  render();
}

async function findLocation() {
  clearError();
  const lat = Number(document.getElementById("lat").value);
  const lon = Number(document.getElementById("lon").value);
  try {
    currentCityData = await getLocData(lat, lon);
    persistCityData(currentCityData);
  } catch {
    currentCityData = {
      name: "Unknown location",
      lat,
      lon,
      timezone: formatOffset(Math.round(lon / 15) * 60),
    };
  }
  persistCity(currentCityData.name);
  render();
}

function render() {
  if (!currentCityData) return;
  const date = document.getElementById("date").value;
  document.getElementById("card-city").textContent = fullCityName(currentCityData);
  document.getElementById("card-coords").textContent =
    `${latStr(currentCityData.lat)} ${longStr(currentCityData.lon)}`;
  document.getElementById("card-date").textContent = fullDate(date);
  document.getElementById("card-hebrew-date").textContent = hebrewDate(new Date(date));
  document.getElementById("card-tz").textContent = timeZoneStr(currentCityData, date);
  document.getElementById("card-direction").textContent = greatCircleDirection(
    currentCityData.lat,
    currentCityData.lon,
    MIKDASH_LAT,
    MIKDASH_LON
  );
  syncCurrentTime(currentCityData, date);

  if (starsReady) renderStars(currentCityData, date);
  if (zmanimReady) renderZmanim(currentCityData, date);
}

function syncCurrentTime(cityData, date) {
  if (currentTimeTimer !== null) {
    clearInterval(currentTimeTimer);
    currentTimeTimer = null;
  }
  const currentTime = document.getElementById("card-current-time");
  if (date !== currentDateInTimeZone(cityData.timezone)) {
    currentTime.textContent = "";
    return;
  }
  const update = () => {
    currentTime.textContent = currentTimeStr(cityData.timezone);
  };
  update();
  currentTimeTimer = setInterval(update, 1000);
}
