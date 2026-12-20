// Model parameters. Each value says where it comes from: a cited source, the brief, or an
// ASSUMPTION to be calibrated with real data (carrier quotes, pilot history). See docs/brief.md.

export const scoringConfig = {
  /** Weights of the 0..100 display score (brief §4; the team may change them). */
  weights: { onTime: 0.4, lateness: 0.2, quantity: 0.2, quality: 0.2 },
  /** Lateness sub-score = 100 · exp(−avgLateDays / latenessScaleDays). ASSUMPTION. */
  latenessScaleDays: 3,
  /** Bayesian shrinkage: each rate is pulled toward the prior as if it had this many extra deliveries. */
  priorStrength: 5,
  /** Prior rates when a category mean is not available. ASSUMPTION. */
  priorRates: { onTime: 0.8, quantity: 0.9, quality: 0.98 },
  /** A network score is shown only when this many distinct buyers contributed (competition law, brief §6). */
  networkMinBuyers: 3,
  /** Confidence by completed deliveries: below low → "low", below high → "medium". */
  confidence: { low: 5, high: 20 },
} as const;

export const leadTimeConfig = {
  // History policy, product brief §6 and owner request 2026-12-20.
  minHistory: 5,
  minRouteDeliveries: 3,
  halfLifeDays: 90,
  // ASSUMPTION (2026-12-20): fixed full-day Turkish holidays, plus dated closures as needed.
  holidays: ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"],
  // ASSUMPTIONS (brief §6, 2026-12-20): road detour, speed (500 km in 9 h),
  // part-load consolidation, parcel service radius and stated prep uncertainty.
  roadFactor: 1.3,
  roadSpeedKmh: 500 / 9,
  ltlConsolidationDays: 1,
  parcelSameDayRadiusKm: 300,
  statedP80Factor: 1.3,
  // Driving limit per owner specification, 2026-12-20.
  maxDrivingHours: 9,
} as const;

export const freightConfig = {
  // Istanbul European side, 2026-12-15 (halktv.com.tr, docs/research.md).
  dieselTryPerLitre: 85.9,
  // ASSUMPTIONS, owner brief 2026-12-20. Fixed TRY/day includes depreciation,
  // insurance, kasko, inspection and parking. Wear covers tyres and maintenance.
  vehicles: {
    truck: { litresPer100Km: 28, fixedTryPerDay: 2400, wearTryPerKm: 4.5, payloadKg: 15000 },
    semi: { litresPer100Km: 33, fixedTryPerDay: 3600, wearTryPerKm: 5.5, payloadKg: 24000 },
    van: { litresPer100Km: 12, fixedTryPerDay: 1100, wearTryPerKm: 2, payloadKg: 1500 },
  },
  // Class 3, KGM 2026-07-01 tariff via hangikredi.com and mansethaber.com (2026-12-20).
  osmangaziTry: 2225,
  // ASSUMPTION, owner brief 2026-12-20: class 3 proxy on all road km and vehicles.
  motorwayTryPerKm: 3.10,
  // eleman.net 2026 gross monthly pay and alomaliye.com 2026 incentivised SGK
  // employer factor, supplied 2026-12-20. Owner basis: 22 nine-hour days/month.
  driverGrossTry: 65100,
  employerFactor: 1.22,
  workingDaysPerMonth: 22,
  workHoursPerDay: 9,
  // ASSUMPTIONS, owner brief 2026-12-20.
  overnightTry: 900,
  loadingHours: 1,
  unloadingHours: 1,
  margin: 0.12,
  // ASSUMPTIONS, 2026-12-20: regular intercity lanes have a paying return load.
  // Smaller shipments share a vehicle, with a minimum for carrier handling.
  returnLoadFromKm: 100,
  fullLoadShare: 0.6,
  ltlMinimumTry: 1800,
  // ASSUMPTIONS, brief §6, 2026-12-20: parcel tariff floor and desi divisor.
  parcelMaxKg: 50,
  parcelBaseTry: 250,
  parcelTryPerKg: 15,
  volumetricDivisorCm3PerKg: 3000,
} as const;
