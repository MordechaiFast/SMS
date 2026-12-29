/* How to compute planetary positions
By Paul Schlyter, Stockholm, Sweden
email: pausch@stjarnhimlen.se or WWW: http://stjarnhimlen.se/

Implimented in JavaScript by Mordechai Fast <mordechai.fast@gmail.com>

Methods to compute the positions for the Sun and Moon and the major planets, as
well as for comets and minor planets, from a set of orbital elements.

The algorithms have been simplified as much as possible while still keeping a 
fairly good accuracy. The accuracy requirements are modest: a final position 
with an error of no more than 1-2 arc minutes (one arc minute = 1/60 degree). 
This accuracy is in one respect quite optimal: it is the highest accuracy one 
can strive for, while still being able to do many simplifications. The 
simplifications made here are:

1: Nutation and aberration are both ignored.
-- UPDATE -- Aberration and the largest terms of nutation are included, in
   order to get solar positions correct within about 8 arcseconds for this
   century.
2: Planetary aberration (i.e. light travel time) is ignored.
3: The difference between Terrestial Time/Ephemeris Time (TT/ET), and 
   Universal Time (UT) is ignored.
4: Precession is computed in a simplified way, by a simple addition to the
   ecliptic longitude.
5: Higher-order terms in the planetary orbital elements are ignored. This will
   give an additional error of up to 2 arc min in 1000 years from now. For the
   Moon, the error will be larger: 7 arc min 1000 years from now. This error
   will grow as the square of the time from the present.
6: Most planetary perturbations are ignored. Only the major perturbation terms
   for the Moon, Jupiter, Saturn, and Uranus, are included. If still lower
   accuracy is acceptable, these perturbations can be ignored as well.
7: The largest Uranus-Neptune perturbation is accounted for in the orbital
   elements of these planets. Therefore, the orbital elements of Uranus and
   Neptune are less accurace, especially in the distant past and future. The
   elements for these planets should therefore only be used for at most a few
   centuries into the past and the future.
*/

const norm = (deg) => deg >= 0 ? deg % 360 : deg % 360 + 360;
const normHA = (deg) => {
    deg %= 360;
    if (deg <= -180)
        return deg + 360;
    if (deg > 180)
        return deg - 360;
    return deg;
};
const sin = (deg) => Math.sin(deg * Math.PI / 180);
const cos = (deg) => Math.cos(deg * Math.PI / 180);
const tan = (deg) => Math.tan(deg * Math.PI / 180);
const asin = (x) => (180 / Math.PI) * Math.asin(x);
const acos = (x) => (180 / Math.PI) * Math.acos(x);
const atan = (x) => (180 / Math.PI) * Math.atan(x);
const atan2 = (x, y) => (180 / Math.PI) * Math.atan2(x, y);

// The time scale in these formulae are counted in days. Hours, minutes, seconds
// are expressed as fractions of a day. Day 0.0 occurs at 2000 Jan 0.0 UT (or 
// 1999 Dec 31, 0:00 UT).
// Day count from Y2K given JS Date or Julian Day
function days(date) {
    if (date instanceof Date) {
        const epoch = new Date("2000-01-01T00:00:00Z");
        const diff = date - epoch;
        return diff / (1000 * 60 * 60 * 24) + 1;
    } else if (typeof date === "string") {
        return days(new Date(date));
    } else {  // Assume date is a Julian Day
        return date - 2451543.5;
    }
}
function daysToDate(days) {
    const unixEpochDay = -10956;
    const msPerDay = 1000 * 60 * 60 * 24;
    const ms = (days - unixEpochDay) * msPerDay;
    return new Date(ms);
}


import {
    elements,
    eclipticObliquity,
    // obliquity of the ecliptic (ε) (angle of the ecliptic to the equator)
    DAYS_IN_YEAR,
    precessionCorrection,
    perturbations,
    K,  // Constant of aberration
    nutationLong, nutationObliq,
    parallaxMoon, parallaxPlanet,
    B, A,  // Earth's polar and equitorial radii
    REFRACTION_HORIZON,
    PLANETARY_DIAMETERS,
    BRIGHTNESS_PARMS,
    k,   // Gauss' gravitational constant
} from "./planetaryData.js";

/*  The primary orbital elements are here denoted as:

    a = semi-major axis, or mean distance (from Sun in AU, astronomical units,
        and for the Moon measured from the Earth, in Earth radii)
    e = eccentricity (ratio. 0=circle, 0-1=ellipse, 1=parabola)
    i = inclination to the ecliptic (plane of the planet's orbit)
    N = (Ω) longitude of the ascending node
        (degrees from equinox where the planet's orbit crosses the ecliptic)
    w = (ω) argument of perihelion (degrees from ascending node)
    M = mean anomaly (degrees from perihelion; increases uniformly with time)

Related orbital elements are:

    E = eccentric anomaly, defined by Kepler's equation:   M = E - e * sin(E)
        An auxiliary angle to compute the position in an elliptic orbit.
    v = (ν) true anomaly, the angle from perihelion to the planet, as seen
        from the Sun
    r = heliocentric distance, the planet's distance from the Sun in AU

The positions computed below are for the 'equinox of the day', which is
suitable for computing rise/set times, but not for plotting the position on a
star map drawn for a fixed epoch. In the latter case, correction for precession
must be applied, which is most simply performed as a rotation along the ecliptic.
*/

function heliocentric(planet, date) {
    if (typeof planet !== "string") {
        return heliocentricComet(planet, date);
    }
    
    // Orbital elements
    let { N, i, w, a, e, M } = elements(planet, date);
    M *= Math.PI / 180;  // In radians
    
    // Orbital longitude and distance - Equation of Kepler
    let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    let previous = 0
    while (Math.abs(E - previous) > 1e-10) {
        previous = E;
        E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    
    const xv = a * (Math.cos(E) - e);
    const yv = a * (1 - e**2)**.5 * Math.sin(E);
    
    const v = atan2(yv, xv);
    let r = (xv**2 + yv**2)**.5;
    
    // Heliocentric ecliptic coordinates (geocentric for the Moon)
    let x = r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i));
    let y = r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i));
    let z = r * sin(v + w) * sin(i);
    
    let longitude = atan2(y, x);
    let latitude = atan2(z, (x**2 + y**2)**.5);
    // Correct for perturbations
    const { longCorrection, latCorrection, rCorrection }
        = perturbations(planet, date);
    longitude += longCorrection;
    latitude += latCorrection;
    r += rCorrection;
    
    x = r * cos(longitude) * cos(latitude);
    y = r * sin(longitude) * cos(latitude);
    z = r * sin(latitude);

    return { x, y, z, long: longitude, lat: latitude, r };
}

function geocentric(planet, date) {
    let {
        x: xHeliocentric, y: yHeliocentric, z:zHeliocentric,
        long: longitude, lat: latitude, r
    } = heliocentric(planet, date);

    let distance;
    if (planet === "Sun"  || planet === "Moon") {
        distance = r;
    } else {
        const {x: xSun, y: ySun} = heliocentric("Sun", date);
        const x = xHeliocentric + xSun;
        const y = yHeliocentric + ySun;
        const z = zHeliocentric;
        longitude = atan2(y, x);
        latitude = atan2(z, (x**2 + y**2)**.5);
        distance = (x**2 + y**2 + z**2)**.5;
    }

    return {
        r,  // Planet's heliocentric distance
        long: longitude,  // Geocentric ecliptic
        lat: latitude,
        R: distance,  // Planet's geocentric distance
    };
}

function equitorial(longitude, latitude, date, observed) {
    let obliquity = eclipticObliquity(date);
    if (observed) {
        // aberration correction
        const { e, w } = elements("Sun", date);
        const SunLong = heliocentric("Sun", date).long;
        longitude += K * (e * cos(w - longitude) - cos(SunLong - longitude))
            / cos(latitude);
        latitude += K * -sin( latitude *
            (sin(SunLong - longitude) - e * sin(w - longitude)) );
        // nutation corection
        const MoonNode = elements("Moon", date).N
        longitude += nutationLong * sin(MoonNode);
        obliquity += nutationObliq * cos(MoonNode);
    }
    // Ecliptic rectangular coordinates
    const xEcliptic = cos(longitude) * cos(latitude);
    const yEcliptic = sin(longitude) * cos(latitude);
    const zEcliptic = sin(latitude);
    // Equatorial rectangular coordinates
    const xEquatorial = xEcliptic;
    const yEquatorial = yEcliptic * cos(obliquity) - zEcliptic * sin(obliquity);
    const zEquatorial = yEcliptic * sin(obliquity) + zEcliptic * cos(obliquity);

    const rightAscension = atan2(yEquatorial, xEquatorial);
    const declination = atan2(zEquatorial, (xEquatorial**2 + yEquatorial**2)**.5);

    return {
        RA: norm(rightAscension),
        dec: declination
    };
}

function position(planet, date, epoch){
    let { long: longitude, lat: latitude, R } = geocentric(planet, date);

    if (epoch !== undefined) {
        longitude += precessionCorrection(date, epoch);
    }

    return { r: R, ...equitorial(longitude, latitude, date, !epoch) };
}

function meanSun(date) {
    const { w, M } = elements("Sun", date);
    return norm(w + M);
    // Mean longitude position of the planet in degrees from the equinox.
}

function siderealTime(days, longitude) {
    const midnight = Math.floor(days);
    const fractionOfDay = days - midnight;
    const sunMeanLongitude = meanSun(days);
    // Greenwich Mean Sidereal Time
    // (Right Ascension of the meridian at 0 longitude.
    // First compute the Sidreal Time at UTC midnight
    // if the Sun where not to move between then and now.)
    const GMST0 = sunMeanLongitude + 180;
    // Current Greenwich Mean Sidereal Time
    const GMST = GMST0 + fractionOfDay * 360;
    // Local Sidereal Time
    const LST = GMST + longitude;  // East positive, West negative
    return norm(LST);  // in degrees
}

function localPosition(RA, declination, date, longitude, latitude) {
    // Local Sidereal Time
    const LST = siderealTime(date, longitude);
    // Hour Angle
    let HA = normHA(LST - RA);

    // Rectangular equatorial coordinates
    const x = cos(HA) * cos(declination);
    const y = sin(HA) * cos(declination);
    const z = sin(declination);
    
    // Local zenith-centered coordinates
    const xLocal = x * sin(latitude) - z * cos(latitude);
    const yLocal = y;
    const zLocal = x * cos(latitude) + z * sin(latitude);

    const azimuth = atan2(yLocal, xLocal);
    const altitude = atan2(zLocal, (xLocal**2 + yLocal**2)**.5);

    return {
        // Adjust azimuth to 0 = North, 90 = East, 180 = South, 270 = West
        azimuth: norm(azimuth + 180),
        altitude: altitude,
    };
}

const e2 = 1 - (B/A)**2;  // Eccentricity squared of Earth's eliptiod
const geocentricLatitude = (latitude, hight=0) => {
    const N = A / (1 - e2 * sin(latitude)**2)**.5;
    const x = (N + hight) * cos(latitude);
    const z = (N + (1 - e2) + hight) * sin(latitude);
    return {
        gLat: atan2(z, x),
        // distance from the center of the Earth
        rho: (x**2 + z**2)**.5 / A
    };
};


const topocentricAltitude = (altitude, parallax) =>
    altitude - parallax * cos(altitude);

function topocentric(RA, declination, parallax, date, longitude, latitude) {
    const { gLat, rho } = geocentricLatitude(latitude);
    // Local Sidereal Time
    const LST = siderealTime(date, longitude);
    // Hour Angle
    let HA = normHA(LST - RA);
    
    const g = atan2(tan(gLat), cos(HA));
    RA -= parallax * rho * cos(gLat) * sin(HA) / cos(declination);
    declination -= parallax * rho
        * (g ? sin(gLat) * sin(g - declination) / sin(g)
             : sin(-declination) * cos(HA));
    
    return { RA, dec: declination };
}

const settingTime = true, risingTime = false;
function riseTime(planet, days, longitude, latitude, setting, altitude) {
    // For the Sun or stars and planets.
    // The Moon requires correction for parallax and variable semi-diameter.
    if (altitude === undefined) {
        const radius = diameter(planet, days)[0] / 3600 / 2;
        altitude = REFRACTION_HORIZON - radius;
        if (planet === "Moon") {
            altitude += parallaxMoon(position("Moon", days).r);
        }
    }
    
    const midnight = Math.floor(days);
    const localNoon = midnight + .5 - longitude / 360;  // Local standard time
    let time = localNoon;
    let previous = 0;
    while (Math.abs(time - previous) > 1 / (24 * 60 * 60)) {
        // Meridian transit RA (Equation of Time)
        const { RA, dec } = position(planet, time);
        const GMST0 = meanSun(time) + 180;
        const transit = norm(RA - GMST0 - longitude);
        
        // Hour angle of the rise/set time
        let LHA;
        const cosLHA = (
            (sin(altitude) - sin(latitude) * sin(dec))
            / (cos(latitude) * cos(dec))
        );
        if (cosLHA < -1) {
            LHA = 180;
        } else if (cosLHA > 1) {
            LHA = 0;
        } else {
            LHA = acos(cosLHA);
        }

        const degreesPerDay = previous ? 360
                              : 360 * (DAYS_IN_YEAR + 1 / DAYS_IN_YEAR);
        // to account for the difference between the solar day and the 
        // sidereal day in the first estimation
        previous = time;
        time = midnight + transit / 360 + (setting ? 1 : -1) * LHA / degreesPerDay;
    }
    return time;
}

function diameter (planet, date) {
    const R = geocentric(planet, date).R;
    return [
        // R - planet's geocentric distance
        PLANETARY_DIAMETERS[planet][0] / R,  // equatorial
        (PLANETARY_DIAMETERS[planet][1]
         ?? PLANETARY_DIAMETERS[planet][0]) / R  // polar
    ];
}

function elongation(planet, date) {
    // Apparent angular distance of the planet from the Sun
    const {
        r,  // Planet's heliocentric distance
        R,  // Planet's geocentric distance
        long: longitude,
        lat: latitude
    } = geocentric(planet, date);
    const {r: s, long: sunLongitude} = geocentric("Sun", date);

    if (planet === "Moon") {
        return acos(cos(sunLongitude - longitude) * cos(latitude));
    }
    return acos((R**2 + s**2 - r**2) / (2 * R * s));
}

function phase(planet, date) {
    const {
        r,  // Planet's heliocentric distance
        R,  // Planet's geocentric distance
        long: longitude,
        lat: latitude
    } = geocentric(planet, date);
    const {r: s, long: sunLongitude} = geocentric("Sun", date);

    // Phase angle (0 = Illuminated portion directly facing Earth)
    // 0 = "full", 90 = "half", 180 = "new"
    let phaseAngle;
    if (planet === "Moon") {
        const elongation = acos(cos(sunLongitude - longitude) * cos(latitude));
        phaseAngle = 180 - elongation;
    } else {
        phaseAngle = acos((R**2 + r**2 - s**2) / (2 * R * r));
    }
    return (1 + cos(phaseAngle)) / 2;
}

function brightness(planet, date) {
    let {
        r,  // Planet's heliocentric distance
        R,  // Planet's geocentric distance
        long: longitude,
        lat: latitude
    } = geocentric(planet, date);
    const {
        r: s,
        long: sunLongitude,
    } = geocentric("Sun", date);

    let phaseAngle;
    if (planet === "Moon") {
        const elongation = acos(cos(sunLongitude - longitude) * cos(latitude));
        phaseAngle = 180 - elongation;
        r = s;
    } else {
        phaseAngle = acos((R**2 + r**2 - s**2) / (2 * R * r));
    }
    const prams = BRIGHTNESS_PARMS[planet];

    let magnitude = prams[0] + 5 * Math.log10(r * R) + prams[1] * phaseAngle
                    + ((prams[2] * phaseAngle ** prams[3]) || 0);

    if (planet === "Saturn") {
        const i = BRIGHTNESS_PARMS.Rings.i;
        const N = BRIGHTNESS_PARMS.Rings.N[0] + BRIGHTNESS_PARMS.Rings.N[1] * date;
        const tilt = asin(
            sin(latitude) * cos(i)
            - cos(latitude) * sin(i) * sin(longitude - N)
        );
        const M = BRIGHTNESS_PARMS.Rings.Mag;
        const ringMagnitude = M[0] * sin(Math.abs(tilt)) + M[1] * sin(tilt)**2;
        magnitude += ringMagnitude;
    }
    return magnitude;
}

function precess(RA, dec, date, epoch=2000, startEpoch=2000) {
    // Precession of celestrial object at the given RA/decl on the starting 
    // epoch to the epoch or date. To move from the date to the epoch, use 
    // negitave date.
    const obliquity = eclipticObliquity(date);

    let xEquatorial = cos(RA) * cos(dec);
    let yEquatorial = sin(RA) * cos(dec);
    let zEquatorial = sin(dec);

    let xEcliptic = xEquatorial;
    let yEcliptic = yEquatorial * cos(-obliquity)
                    - zEquatorial * sin(-obliquity);
    let zEcliptic = yEquatorial * sin(-obliquity)
                    + zEquatorial * cos(-obliquity);

    let longitude = atan2(yEcliptic, xEcliptic);
    let latitude = asin(zEcliptic);

    longitude -= precessionCorrection(date, epoch, startEpoch);

    xEcliptic = cos(longitude) * cos(latitude);
    yEcliptic = sin(longitude) * cos(latitude);
    zEcliptic = sin(latitude);

    xEquatorial = xEcliptic;
    yEquatorial = yEcliptic * cos(obliquity)
                  - zEcliptic * sin(obliquity);
    zEquatorial = yEcliptic * sin(obliquity)
                  + zEcliptic * cos(obliquity);

    RA = atan2(yEquatorial, xEquatorial);
    dec = asin(zEquatorial);

    return { RA: norm(RA), dec };
}

/*  Elements used in orbits of comets:

    q  = a*(1-e) = perihelion distance
    Q  = a*(1+e) = aphelion distance
    P  = a ^ 1.5 = orbital period (years if a is in AU, astronomical units)
    n  = 360_deg / P  = Daily motion in degrees/day
    T  = Epoch_of_M - (M/360_deg) / P  = time of perihelion
 */
function heliocentricComet(comet, date) {
    let { N, i, w, e, q, a, epoch} = {...comet};
    if (epoch !== undefined) {
        N -= precessionCorrection(date, 2000, epoch);
    }
    const cometDay = date - comet.T;

    if (a === undefined) {
        if (e < .98 || e > 1.02) {
            a = q / (1 - e);
        } else {
            a = .75 * cometDay * k * ((1 + e) / q**3)**.5;
        }
    }
    
    let v, r;
    if (e < .98) {
        // eliptic
        const P = Math.abs(a)**1.5 / k;
        const M = cometDay / P;  // In radians
        let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
        let previous = 0
        while (Math.abs(E - previous) > 1e-10) {
            previous = E;
            E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
        }
        
        const xv = a * (Math.cos(E) - e);
        const yv = a * (1 - e**2)**.5 * Math.sin(E);
        
        v = atan2(yv, xv);
        r = (xv**2 + yv**2)**.5;
    } else {
        // parabolic
        const h = 1.5 * (cometDay * (k / 2**.5) / q**1.5);
        const g = (1 + h**2)**.5;
        const s = (g + h)**(1/3) - (g - h)**(1/3);
        
        v = 2 * atan(s);
        r = q * (1 + s**2);
    }
    
    // Heliocentric ecliptic coordinates
    let x = r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i));
    let y = r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i));
    let z = r * sin(v + w) * sin(i);
    
    let longitude = atan2(y, x);
    let latitude = atan2(z, (x**2 + y**2)**.5);

    return { x, y, z, long: longitude, lat: latitude, r };
}

export {
    days, daysToDate, 
    position, localPosition, precess,
    topocentricAltitude, topocentric,
    settingTime, risingTime, riseTime,
    diameter, elongation, phase, brightness,
};
export {  // For testing
    elements, heliocentric, geocentric,
    meanSun, siderealTime, 
    parallaxMoon, parallaxPlanet, geocentricLatitude,
    norm, normHA, precessionCorrection,
};
