const ORBITAL_ELEMENTS = {
  Sun: {
    N: [0, 0],
    i: [0, 0],
    w: [282.9404, 4.70935e-5],
    a: [1.0, 0],
    e: [0.016709, -1.151e-9],
    M: [356.0470, 0.9856002585]
  },
  Moon : {
    N: [125.1228, -0.0529538083],
    i: [5.1454, 0],
    w: [318.0634, 0.1643573223],
    a: [60.2666, 0],
    e: [0.054900, 0],
    M: [115.3654, 13.0649929509]
  },
  Mercury: {
    N: [48.3313, 3.24587e-5],
    i: [7.0047, 5.00e-8],
    w: [29.1241, 1.01444e-5],
    a: [0.387098, 0],
    e: [0.205635, 5.59e-10],
    M: [168.6562, 4.0923344368]
  },
  Venus: {
    N: [76.6799, 2.46590e-5],
    i: [3.3946, 2.75e-8],
    w: [54.8910, 1.38374e-5],
    a: [0.723330, 0],
    e: [0.006773, -1.302e-9],
    M: [48.0052, 1.6021302244]
  },
  Mars: {
    N: [49.5574, 2.11081e-5],
    i: [1.8497, -1.78e-8],
    w: [286.5016, 2.92961e-5],
    a: [1.523688, 0],
    e: [0.093405, 2.516e-9],
    M: [18.6021, 0.5240207766]
  },
  Jupiter: {
    N: [100.4542, 2.76854e-5],
    i: [1.3030, -1.557e-7],
    w: [273.8777, 1.64505e-5],
    a: [5.20256, 0],
    e: [0.048498, 4.469e-9],
    M: [19.8950, 0.0830853001]
  },
  Saturn: {
    N: [113.6634, 2.38980e-5],
    i: [2.4886, -1.081e-7],
    w: [339.3939, 2.97661e-5],
    a: [9.55475, 0],
    e: [0.055546, -9.499e-9],
    M: [316.9670, 0.0334442282]
  },
  Uranus: {
    N: [74.0005, 1.3978e-5],
    i: [0.7733, 1.9e-8],
    w: [96.6612, 3.0565e-5],
    a: [19.18171, -1.55e-8],
    e: [0.047318, 7.45e-9],
    M: [142.5905, 0.011725806]
  },
  Neptune: {
    N: [131.7806, 3.0173e-5],
    i: [1.7700, -2.55e-7],
    w: [272.8461, -6.027e-6],
    a: [30.05826, 3.313e-8],
    e: [0.008606, 2.15e-9],
    M: [260.2471, 0.005995147]
  },
};
const norm = (deg) => deg >= 0 ? deg % 360 : deg % 360 + 360;
const elements = (planet, days) => {
    planet = ORBITAL_ELEMENTS[planet];
    return {
        N: norm(planet.N[0] + planet.N[1] * days),
        i: planet.i[0] + planet.i[1] * days,
        w: norm(planet.w[0] + planet.w[1] * days),
        a: planet.a[0] + planet.a[1] * days,
        e: planet.e[0] + planet.e[1] * days,
        M: norm(planet.M[0] + planet.M[1] * days)
    };
};

// obliquity of the ecliptic (ε) (angle of the ecliptic to the equator)
const eclipticObliquity = (days) => 23.4393 - 3.563e-7 * days;  // in degrees

const DAYS_IN_YEAR = 365.2422;
const  precessionCorrection = (days, epoch=2000, startEpoch=2000) =>
    3.82394e-5 * (DAYS_IN_YEAR * (startEpoch - epoch) - days);
// Add to ecliptic longitude. We ignore precession in ecliptic latitude

const sin = (deg) => Math.sin(deg * Math.PI / 180);
const cos = (deg) => Math.cos(deg * Math.PI / 180);
function perturbations(planet, date) {
    let longCorrection = 0, latCorrection = 0, rCorrection = 0;
    // All perturbation terms that are smaller than 0.01 degrees in longitude or
    // latitude and smaller than 0.1 Earth radii in distance have been omitted here.
    if (planet === "Moon") {
        const { N: Nm, w: wm, M: Mm } = elements("Moon", date);
        const Lm = Nm + wm + Mm;
        const { M: Ms, w: ws } = elements("Sun", date);
        const Ls = Ms + ws;
        const D = Lm - Ls;  // mean elongation
        const F = Lm - Nm;  // argument of latitude
        longCorrection = (
            -1.274 * sin(Mm - 2 * D)    // Evection
            +0.658 * sin(2 * D)         // Variation
            -0.186 * sin(Ms)            // Yearly equation
            -0.059 * sin(2 * Mm - 2 * D)
            -0.057 * sin(Mm - 2 * D + Ms)
            +0.053 * sin(Mm + 2 * D)
            +0.046 * sin(2 * D - Ms)
            +0.041 * sin(Mm - Ms)
            -0.035 * sin(D)             // Parallactic equation
            -0.031 * sin(Mm + Ms)
            -0.015 * sin(2 * F - 2 * D)
            +0.011 * sin(Mm - 4*D)
        );
        latCorrection = (
            -0.173 * sin(F - 2 * D)
            -0.055 * sin(Mm - F - 2 * D)
            -0.046 * sin(Mm + F - 2 * D)
            +0.033 * sin(F + 2 * D)
            +0.017 * sin(2 * Mm + F)
        );
        rCorrection = (
            -0.58 * cos(Mm - 2 * D)
            -0.46 * cos(2 * D)
        );
    } else if (planet === "Jupiter") {
        const Mj = elements("Jupiter", date).M;
        const Ms = elements("Saturn", date).M;
        longCorrection = (
            - 0.332 * sin(2 * Mj - 5 * Ms - 67.6)
            - 0.056 * sin(2 * Mj - 2 * Ms + 21)
            + 0.042 * sin(3 * Mj - 5 * Ms + 21)
            - 0.036 * sin(    Mj - 2 * Ms)
            + 0.022 * cos(    Mj -     Ms)
            + 0.023 * sin(2 * Mj - 3 * Ms + 52)
            - 0.016 * sin(    Mj - 5 * Ms - 69)
        );
    } else if (planet === "Saturn") {
        const Mj = elements("Jupiter", date).M;
        const Ms = elements("Saturn", date).M;
        longCorrection = (
            + 0.812 * sin(2 * Mj - 5 * Ms - 67.6)
            - 0.229 * cos(2 * Mj - 4 * Ms - 2)
            + 0.119 * sin(    Mj - 2 * Ms - 3)
            + 0.046 * sin(2 * Mj - 6 * Ms - 69)
            + 0.014 * sin(    Mj - 3 * Ms + 32)
        );
        latCorrection = (
            - 0.020 * cos(2 * Mj - 4 * Ms - 2)
            + 0.018 * sin(2 * Mj - 6 * Ms - 49)
        );
    } else if (planet === "Uranus") {
        const Mj = elements("Jupiter", date).M;
        const Ms = elements("Saturn", date).M;
        const Mu = elements("Uranus", date).M;
        longCorrection = (
            + 0.040 * sin(Ms - 2 * Mu + 6)
            + 0.035 * sin(Ms - 3 * Mu + 33)
            - 0.015 * sin(Mj -     Mu + 20)
        );
    }
    // Ignore all perturbations in the distances for the outer planets
    return { longCorrection, latCorrection, rCorrection };
}

const K = 20.49552 / 3600; // Constant of aberration
const nutationLong = -17.2/3600;
const nutationObliq = 9.2/3600;

const parallaxMoon = (r) => asin(1 / r);
// r = Moon's distance in Earth radii
const parallaxPlanet = (r) => (8.794 / 3600) / r;
// r = distance of the planet from the Earth, in AU

const B = 6356755, A = 6378140;  // Earth's polar and equitorial radii

const REFRACTION_HORIZON = -0.583;

const PLANETARY_DIAMETERS = {
    Sun: [1919.26],  // in arcseconds
    Moon: [1873.7 * 60],    // for R in Earth radii
    Mercury: [6.74],
    Venus: [16.92],
    Earth: [17.59, 17.53],
    Mars: [9.36, 9.28],
    Jupiter: [196.94, 185.08],
    Saturn: [165.6, 150.8],
    Uranus: [65.8, 62.1],
    Neptune: [62.2, 60.9],
}

const BRIGHTNESS_PARMS = {
    Moon:    [-21.62, 0.026, 4.0e-9, 4],  // for R in Earth radii
    Mercury: [-0.36, 0.027, 2.2e-13, 6],
    Venus:   [-4.34, 0.013, 4.2e-7, 3],
    Mars:    [-1.51, 0.016],
    Jupiter: [-9.25, 0.014],
    Saturn:  [-9.00, 0.044],
    Uranus:  [-7.15, 0.001],
    Neptune: [-6.90, 0.001],
    Rings: { i: 28.06, N: [169.51, 3.823e-5], Mag: [-2.6, 1.2] }
}

const k = 0.01720209895;  // Gauss' gravitational constant

export {
    ORBITAL_ELEMENTS, eclipticObliquity, elements,
    DAYS_IN_YEAR, precessionCorrection,
    perturbations,
    K, nutationLong, nutationObliq,
    parallaxMoon, parallaxPlanet, B, A,
    REFRACTION_HORIZON,
    PLANETARY_DIAMETERS, BRIGHTNESS_PARMS,
    k,
}