import {
  days, daysToDate,
  position, localPosition, precess,
  riseTime, brightness,
} from "../planetaryPositions.js";

const TWILIGHT_LIMIT = -8.5;

const sin = (deg) => Math.sin(deg * Math.PI / 180);
const cos = (deg) => Math.cos(deg * Math.PI / 180);
const acos = (x) => (180 / Math.PI) * Math.acos(x);
const angularSeparation = (a1, d1, a2, d2) =>
  acos(sin(d1) * sin(d2) + cos(d1) * cos(d2) * cos(a1 - a2));

function todaysStars(date, stars, translations, maxDistance) {
  const starMeans = [];
  for (const star of stars) {
    const starToday = precess(
      star.ra + (date / 365.25 * star.pmRA / 3600 / 1000),
      star.dec + (date / 365.25 * star.pmDec / 3600 / 1000),
      date
    );
    starMeans.push({
      name: translations[star.name] ? star.name : "",
      des: `${star.des.slice(-3)} ${star.con}`,
      rightAscension: starToday.RA,
      declination: starToday.dec,
      mag: star.mag,
    });
  }
  starMeans.sort((a, b) => a.declination - b.declination);

  // Precompute nearby pair distances
  const nearby = new Map();
  for (let i = 0; i < starMeans.length; i++) {
    const a = starMeans[i];
    for (let j = i + 1; j < starMeans.length; j++) {
      const b = starMeans[j];
      if (b.declination - a.declination > maxDistance) {
        break;
      }
      const d = angularSeparation(
        a.rightAscension, a.declination,
        b.rightAscension, b.declination
      );
      if (d <= maxDistance) {
        if (!nearby.has(i)) nearby.set(i, []);
        if (!nearby.has(j)) nearby.set(j, []);
        nearby.get(i).push([j, d]);
        nearby.get(j).push([i, d]);
      }
    }
  }
  return { starMeans, nearby };
}

// Generate today's planet positions (adapt planetsForJD -> same shape as starMeans)
function todaysPlanets(date, translations) {
  const planets = [
    'Mercury',
    'Venus',
    'Mars',
    'Jupiter',
    'Saturn'
  ];

  let planetMeans = planets.map(planet => ({
    name: planet, ...position(planet, date), mag: brightness(planet, date)
  }));
  planetMeans.sort((a, b) => a.dec - b.dec);
  planetMeans = planetMeans.map(p => ({
    name: /* translations[p.name] ?? */ p.name,
    des: p.name,
    rightAscension: p.RA,
    declination: p.dec,
    mag: p.mag,
    type: 'planet',
  }));
  return planetMeans;
}

/**Source: Sky and Telescope ... */
function atmosphericExtinction(altitude, k=0.25) {
  // k = atmospheric extinction at zenith (magnitudes/air mass)
  const sin = Math.sin(altitude * Math.PI / 180);
  const airMass = ( altitude > 10 ? 1 / sin :
                    1 / (sin + 0.025 * Math.exp(-11 * sin)) );
  return k * airMass;
}
function isVisible(sunPos, starPos, magnitude, atmosphere={}) {
  if (starPos.altitude < 0)
    return false;

  const observedMag = magnitude + atmosphericExtinction(starPos.altitude, atmosphere.atmosphericExtinction);
  const m = observedMag - .25;  // Atmospheric extinction assumed by threshold formula
  const x = angularSeparation(starPos.azimuth, starPos.altitude,
                              sunPos.azimuth, sunPos.altitude);
  const threshold = (m <= 4.2 ? -2.47 - 1.23 * m : 15.62 - 6.61 * m)
                  - Math.max(0.0338 * (58 - x), 0);
  return sunPos.altitude <= threshold;
}

function roundDay(jd, seconds = 1) {
  const step = seconds / 86400;
  return Math.round(jd / step) * step;
}

export default function listVisibleStars(dateStr, locationData, stars, translations, settings = {}) {
  const date = days(dateStr);
  const sunset = riseTime(
    "Sun", date, locationData.lon, locationData.lat, settings.mornEve);
  const dusk = riseTime(
    "Sun", date, locationData.lon, locationData.lat, settings.mornEve, TWILIGHT_LIMIT);
  const { starMeans, nearby } = todaysStars(
    sunset, stars, translations, settings.maxDistance);
  const planetMeans = todaysPlanets(sunset, translations);

  // Visibility search
  const visibleList = new Map();
  const visibleIndices = new Set();
  const closeGroups = [];
  const groupKeys = new Set();

  let time = roundDay(sunset, settings.step);
  while (settings.mornEve ? time <= dusk : time >= dusk) {
    const sun = position("Sun", time);
    const sunPos = localPosition(sun.RA, sun.dec, time, locationData.lon, locationData.lat);

    for (let i = 0; i < starMeans.length; i++) {
      if (visibleIndices.has(i)) {
        continue;
      }

      const star = starMeans[i];
      const starPos = localPosition(
        star.rightAscension, star.declination, time, locationData.lon, locationData.lat);
      if (!isVisible(sunPos, starPos, star.mag, settings)) {
        continue;
      }
      visibleIndices.add(i);
      visibleList.set(star.des, {
        solarDepression: sunPos.altitude,
        time: daysToDate(time),
        starPos,
        name: star.name,
        type: 'star'
      });

      // Find visible triples including this star
      const neighbors1 = nearby.get(i) || [];
      for (const n1 of neighbors1) {
        const j = n1[0];
        if (!visibleIndices.has(j)) {
          continue;
        }
        const neighbors2 = nearby.get(j) || [];
        for (const n2 of neighbors2) {
          const k = n2[0];
          if (k === i || !visibleIndices.has(k)) {
            continue;
          }
          const key = [i, j, k].sort().join(",");
          if (groupKeys.has(key)) {
            continue;
          }
          groupKeys.add(key);
          closeGroups.push({
            solarDepression: sunPos.altitude,
            time: daysToDate(time),
            stars: [starMeans[i], starMeans[j], starMeans[k]],
          });
        }
      }
    }

    // Check planets separately so they don't interfere with star indexing / grouping
    for (const planet of planetMeans) {
      const planetPos = localPosition(
        planet.rightAscension, planet.declination, time, locationData.lon, locationData.lat);
      if (!isVisible(sunPos, planetPos, planet.mag, settings)) {
        continue;
      }
      const key = planet.des || planet.name;
      if (!visibleList.has(key)) {
        visibleList.set(key, {
          solarDepression: sunPos.altitude,
          time: daysToDate(time),
          starPos: planetPos,
          name: planet.name,
          type: 'planet'
        });
      }
    }

    time += 1 / 86400 * (settings.mornEve ? settings.step : -settings.step);
  }
  return { visibleList, closeGroups };
}
