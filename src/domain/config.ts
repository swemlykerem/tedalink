// Model parameters. Each value says where it comes from: a cited source, the brief, or an
// ASSUMPTION to be calibrated with real data (carrier quotes, pilot history).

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
  /** Below this many historical orders the supplier's stated prep days are used. */
  minHistory: 5,
  /** Road distance ≈ great-circle distance × this factor. ASSUMPTION. */
  roadFactor: 1.3,
  /** Road kilometres a truck covers per day. ASSUMPTION. */
  kmPerDay: 500,
  /** Extra day for consolidating a part load (parsiyel). ASSUMPTION. */
  ltlConsolidationDays: 1,
} as const;

export const freightConfig = {
  /** Diesel, TRY per litre: Istanbul European side, 2026-12-15 (halktv.com.tr). */
  dieselTryPerLitre: 85.9,
  /** Truck fuel use, litres per km. ASSUMPTION. */
  truckLitresPerKm: 0.3,
  /** Driver, tolls, wear and margin per km, TRY. ASSUMPTION. */
  truckNonFuelTryPerKm: 25,
  /** Fixed charge per full truckload, TRY. ASSUMPTION. */
  ftlFixedTry: 3000,
  /** Payload of a full truck, kg. ASSUMPTION. */
  truckPayloadKg: 24000,
  /** Part loads pay their share of a full truck times this premium. ASSUMPTION. */
  ltlPremium: 1.5,
  /** Minimum part-load charge, TRY. ASSUMPTION. */
  ltlMinimumTry: 1500,
  /** Parcel (kargo) up to this chargeable weight, kg. ASSUMPTION. */
  parcelMaxKg: 50,
  /** Parcel tariff: base + per chargeable kg, TRY. ASSUMPTION. */
  parcelBaseTry: 250,
  parcelTryPerKg: 15,
  /** Volumetric weight divisor: cm³ / 3000 (common Turkish desi rule). ASSUMPTION to confirm per carrier. */
  volumetricDivisorCm3PerKg: 3000,
} as const;
