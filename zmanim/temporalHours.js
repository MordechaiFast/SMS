import {
  position, localPosition,
  riseTime, risingTime, settingTime
} from "../planetaryPositions.js";

const sin = (x) => Math.sin(x * Math.PI / 180);
const cos = (x) => Math.cos(x * Math.PI / 180);
const tan = (x) => Math.tan(x * Math.PI / 180);
const asin = (x) => Math.asin(x) * 180 / Math.PI;
const acos = (x) => Math.acos(x) * 180 / Math.PI;
const atan2 = (y, x) => Math.atan2(y, x) * 180 / Math.PI;

const convert = (latitude, azimuth, altitude) => ({
  HA: atan2(sin(azimuth), cos(azimuth) * sin(latitude) + tan(altitude) * cos(latitude)),
  dec: asin(sin(latitude) * sin(altitude) - cos(latitude) * cos(altitude) * cos(azimuth))
})

const refraction = (altitude) => {
  // Source: NOAA Solar Calculator, https://gml.noaa.gov/grad/solcalc/NOAA_Solar_Calculations_day.xls
  let factor;
  if (altitude > 85)
    factor = 0;
  else if (altitude > 5)
    factor = 58.1 / tan(altitude) - 0.07 / tan(altitude)**3 + 0.000086 / tan(altitude)**5;
  else if (altitude > -0.575)
    factor = (
        1735
      - 518.2 * altitude
      + 103.4 * altitude**2
      - 12.79 * altitude**3
      + 0.711 * altitude**4
    );
  else
    factor = -20.772  / tan(altitude);
  return factor / 3600;
}

export function temporalHourR(hour, days, longitude, latitude, dawnElevation=0) {
  hour -= 6;
  /**The apparent latitude accounting for the refraction of celestrial pole */
  const apparentLatitude = latitude + refraction(latitude);
  const midnight = Math.floor(days);
  const localNoon = midnight + .5 - longitude / 360;  // Local standard time
  let time = localNoon;
  let previous = 0;
  while (Math.abs(time - previous) > 1 / (24 * 60 * 60) / 10) {
    const Sun = position("Sun", time);
    const {azimuth, altitude} = localPosition(Sun.RA, Sun.dec, time, longitude, latitude);
    const apparentAltitude = altitude + refraction(altitude);
    // Evaluate apparent hour angle and declination
    const {HA: hourAngle, dec: declination} = convert(
      apparentLatitude, azimuth - 180, apparentAltitude);
    let dawnAngle = acos(
      (sin(dawnElevation) - sin(apparentLatitude) * sin(declination))
      / (cos(apparentLatitude) * cos(declination))
    );
    if (isNaN(dawnAngle))
      dawnAngle = (apparentLatitude + dawnElevation - declination > 90 ? 0 : 180);
    const temporalHour = hourAngle / dawnAngle * 6;
    previous = time;
    time += (hour - temporalHour) / 24;
  }
  return time;
}

/** Calculates the temporal hour as a fraction from sunrise to sunset */
export function temporalHourS(hour, date, longitude, latitude) {
  const sunrise = riseTime("Sun", date, longitude, latitude, risingTime, -5/6);
  const sunset = riseTime("Sun", date, longitude, latitude, settingTime, -5/6);
  return sunrise + (sunset - sunrise) / 12 * hour;
}

/** Calculates the temporal hour as a fraction from dawn to dusk */
export function temporalHourD(hour, date, longitude, latitude, dawnElevation) {
  const dawn = riseTime("Sun", date, longitude, latitude, risingTime, dawnElevation);
  const dusk = riseTime("Sun", date, longitude, latitude, settingTime, dawnElevation);
  return dawn + (dusk - dawn) / 12 * hour;
}
