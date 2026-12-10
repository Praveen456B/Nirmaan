export interface DistrictGeoProperties {
  district: string;
  st_nm: string;
  dt_code?: string;
  st_code?: string;
}

export interface DistrictMetricEntry {
  district: string;
  state: string;
  total: number;
  active: number;
  transitionReady: number;
  placed: number;
  needsFollowUp: number;
}

export interface MatchedDistrictMetrics {
  /** Keyed by `${featureState}::${featureDistrict}` exact map feature key */
  byFeatureKey: Map<string, DistrictMetricEntry>;
  /** Beneficiary rows whose state/district had no matching polygon in the boundary dataset */
  unmatchedRows: DistrictMetricEntry[];
}

const STATE_ALIASES: Record<string, string> = {
  orissa: 'odisha',
  pondicherry: 'puducherry',
  uttaranchal: 'uttarakhand',
  'nct of delhi': 'delhi',
  'new delhi': 'delhi',
  'jammu & kashmir': 'jammu and kashmir',
  'andaman & nicobar': 'andaman and nicobar islands',
  'andaman & nicobar islands': 'andaman and nicobar islands',
  'dadra & nagar haveli': 'dadra and nagar haveli and daman and diu',
  'daman & diu': 'dadra and nagar haveli and daman and diu',
  'dadra and nagar haveli': 'dadra and nagar haveli and daman and diu',
  'daman and diu': 'dadra and nagar haveli and daman and diu',
};

const DISTRICT_ALIASES: Record<string, string> = {
  bangalore: 'bengaluru urban',
  bengaluru: 'bengaluru urban',
  'bangalore urban': 'bengaluru urban',
  'bangalore rural': 'bengaluru rural',
  warangal: 'warangal urban',
  hanumakonda: 'warangal urban',
  hanamkonda: 'warangal urban',
  vishakhapatnam: 'visakhapatnam',
  vizag: 'visakhapatnam',
  allahabad: 'prayagraj',
  gurgaon: 'gurugram',
  mysore: 'mysuru',
  belgaum: 'belagavi',
  gulbarga: 'kalaburagi',
  shimoga: 'shivamogga',
  bellary: 'ballari',
  bijapur: 'vijayapura',
  mangalore: 'dakshina kannada',
  mangaluru: 'dakshina kannada',
  calcutta: 'kolkata',
  bombay: 'mumbai',
  'mumbai city': 'mumbai',
  madras: 'chennai',
  trivandrum: 'thiruvananthapuram',
  cochin: 'ernakulam',
  kochi: 'ernakulam',
  baroda: 'vadodara',
  benares: 'varanasi',
  faizabad: 'ayodhya',
  kanpur: 'kanpur nagar',
  rangareddy: 'ranga reddy',
  medchal: 'medchal malkajgiri',
  'medchal-malkajgiri': 'medchal malkajgiri',
  cuddapah: 'y s r',
  kadapa: 'y s r',
  nellore: 'sri potti sriramulu nellore',
  'spsr nellore': 'sri potti sriramulu nellore',
  pondicherry: 'puducherry',
  narmadapuram: 'hoshangabad',
  dharashiv: 'osmanabad',
  ahilyanagar: 'ahmednagar',
  'chhatrapati sambhajinagar': 'aurangabad',
  'sambhaji nagar': 'aurangabad',
  secunderabad: 'hyderabad',
};

export function cleanGeoToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(district|dist\.?|zilla|mandal)\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeStateName(state: string): string {
  const cleaned = cleanGeoToken(state);
  return STATE_ALIASES[cleaned] || cleaned;
}

export function normalizeDistrictName(district: string): string {
  const cleaned = cleanGeoToken(district);
  return DISTRICT_ALIASES[cleaned] || cleaned;
}

export function buildFeatureKey(stateName: string, districtName: string): string {
  return `${stateName}::${districtName}`;
}

/**
 * Maps database districtBreakdown entries to GeoJSON district features while
 * handling aliases, spelling variants, and state disambiguation without
 * double-counting any beneficiary row.
 */
export function matchDistrictMetricsToFeatures(
  features: Array<{ properties: DistrictGeoProperties }>,
  districtBreakdown: DistrictMetricEntry[]
): MatchedDistrictMetrics {
  const exactLookup = new Map<string, string>();
  const districtCandidates = new Map<string, string[]>();

  for (const feat of features) {
    const rawState = feat.properties.st_nm || '';
    const rawDistrict = feat.properties.district || '';
    const featureKey = buildFeatureKey(rawState, rawDistrict);
    const normState = normalizeStateName(rawState);
    const normDist = normalizeDistrictName(rawDistrict);
    const rawNormDist = cleanGeoToken(rawDistrict);

    exactLookup.set(`${normState}::${rawNormDist}`, featureKey);
    exactLookup.set(`${normState}::${normDist}`, featureKey);

    for (const key of new Set([rawNormDist, normDist])) {
      if (!key) continue;
      const list = districtCandidates.get(key) || [];
      list.push(featureKey);
      districtCandidates.set(key, list);
    }
  }

  const byFeatureKey = new Map<string, DistrictMetricEntry>();
  const unmatchedRows: DistrictMetricEntry[] = [];

  for (const row of districtBreakdown) {
    const rawState = (row.state || '').trim();
    const rawDistrict = (row.district || '').trim();
    if (!rawDistrict) {
      unmatchedRows.push(row);
      continue;
    }

    const normState = normalizeStateName(rawState);
    const cleanedDist = cleanGeoToken(rawDistrict);
    const aliasedDist = normalizeDistrictName(rawDistrict);

    // Special disambiguation: Chhattisgarh's Bijapur vs Karnataka's Vijayapura (formerly Bijapur)
    let targetKey: string | undefined;
    if (normState === 'chhattisgarh' && cleanedDist === 'bijapur') {
      targetKey = exactLookup.get('chhattisgarh::bijapur');
    } else {
      targetKey =
        (normState && exactLookup.get(`${normState}::${cleanedDist}`)) ||
        (normState && exactLookup.get(`${normState}::${aliasedDist}`));
    }

    if (!targetKey) {
      // Fallback: if district matches uniquely across India (or unambiguous alias)
      const candidates =
        districtCandidates.get(aliasedDist) || districtCandidates.get(cleanedDist) || [];
      if (candidates.length === 1) {
        targetKey = candidates[0];
      }
    }

    if (!targetKey) {
      unmatchedRows.push(row);
      continue;
    }

    const existing = byFeatureKey.get(targetKey);
    if (existing) {
      existing.total += row.total;
      existing.active += row.active;
      existing.transitionReady += row.transitionReady;
      existing.placed += row.placed;
      existing.needsFollowUp += row.needsFollowUp;
    } else {
      const [featState, featDistrict] = targetKey.split('::');
      byFeatureKey.set(targetKey, {
        district: featDistrict,
        state: featState,
        total: row.total,
        active: row.active,
        transitionReady: row.transitionReady,
        placed: row.placed,
        needsFollowUp: row.needsFollowUp,
      });
    }
  }

  return { byFeatureKey, unmatchedRows };
}
