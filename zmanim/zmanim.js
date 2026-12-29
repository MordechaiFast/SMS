import { temporalHourR, temporalHourD, temporalHourS } from "./temporalHours.js";
import {
  days, daysToDate,
  riseTime, risingTime, settingTime
} from "../planetaryPositions.js";

function twilightAngle(dateStr, locationData, decentAngle, evening=false) {
  const time = riseTime(
    "Sun",
    days(dateStr),
    locationData.lon,
    locationData.lat,
    evening ? settingTime : risingTime,
    decentAngle
  );
  return daysToDate(time).toLocaleTimeString("he", {
    timeZone: locationData.timezone,
    hour: "2-digit",
    minute: "numeric",
    second: "numeric"
  });
}

function temporalHour(dateStr, locationData, hour, options = {}) {
  const date = days(dateStr);
  const {
    bySunPosition = true,
    graMga = "GRA",
    twilightAngles = {},
  } = options;

  let time;
  if (graMga === "MGA") {
    time = bySunPosition
      ? temporalHourR(hour, date, locationData.lon, locationData.lat, -twilightAngles.alot)
      : temporalHourD(hour, date, locationData.lon, locationData.lat, -twilightAngles.alot);
  } else if (graMga === "MGA2") {
    hour = (hour - 6) * 1.25 + 6;
    time = bySunPosition
      ? temporalHourR(hour, date, locationData.lon, locationData.lat)
      : temporalHourS(hour, date, locationData.lon, locationData.lat);
  } else {
    time = bySunPosition
      ? temporalHourR(hour, date, locationData.lon, locationData.lat)
      : temporalHourS(hour, date, locationData.lon, locationData.lat);
  }
  let timeStr = daysToDate(time).toLocaleTimeString("he", {
    timeZone: locationData.timezone,
    hour: "2-digit",
    minute: "numeric",
    second: "numeric"
  });
  if (timeStr == 'Invalid Date') timeStr = "--:--";
  return timeStr;
}

const evening = true;
const zmanim = {
  "עלות השחר": (date, location, settings) => twilightAngle(date, location, -settings.twilightAngles.alot),
  "משיכיר": (date, location, settings) => twilightAngle(date, location, -settings.twilightAngles.misheyakir),
  "הנץ החמה המישורי": (date, location, settings) => twilightAngle(date, location, -50/60),
  'ס"ז ק"ש גאונים': (date, location, settings) => temporalHour(date, location, 2, settings),
  "סוף זמן קריאת שמע": (date, location, settings) => temporalHour(date, location, 3, settings),
  "סוף זמן תפילה": (date, location, settings) => temporalHour(date, location, 4, settings),
  "חצות היום": (date, location, settings) => temporalHour(date, location, 6, settings),
  "מנחה גדולה": (date, location, settings) => temporalHour(date, location, 6.5, settings),
  "סוף זמן מוסף": (date, location, settings) => temporalHour(date, location, 7, settings),
  "סמוך למנחה": (date, location, settings) => temporalHour(date, location, 9, settings),
  "מנחה קטנה": (date, location, settings) => temporalHour(date, location, 9.5, settings),
  'תוספת שבת ב"ח': (date, location, settings) => temporalHour(date, location, 10, settings),
  "פלג המנחה": (date, location, settings) => temporalHour(date, location, 10.75, settings),
  "שקיעת החמה המישורי": (date, location, settings) => twilightAngle(date, location, -50/60, evening),
  "צאת הכוכבים": (date, location, settings) => twilightAngle(date, location, -settings.twilightAngles.tzeit, evening),
  "צאת שבת": (date, location, settings) => twilightAngle(date, location, -settings.twilightAngles.shabbat, evening),
  "חצות הלילה": (date, location, settings) => twilightAngle(date, location, 90, evening),
}

export { zmanim };