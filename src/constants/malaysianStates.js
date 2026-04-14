export const MALAYSIAN_STATES = [
  'Johor',
  'Kedah',
  'Kelantan',
  'Melaka',
  'Negeri Sembilan',
  'Pahang',
  'Perak',
  'Perlis',
  'Pulau Pinang',
  'Sabah',
  'Sarawak',
  'Selangor',
  'Terengganu',
  'WP Kuala Lumpur',
  'WP Labuan',
  'WP Putrajaya',
];

// Fallback normalizer for anything the server didn't pre-normalize
const GOOGLE_STATE_ALIASES = {
  'Federal Territory of Kuala Lumpur': 'WP Kuala Lumpur',
  'Wilayah Persekutuan Kuala Lumpur': 'WP Kuala Lumpur',
  'Kuala Lumpur': 'WP Kuala Lumpur',
  'Federal Territory of Labuan': 'WP Labuan',
  'Wilayah Persekutuan Labuan': 'WP Labuan',
  'Labuan': 'WP Labuan',
  'Federal Territory of Putrajaya': 'WP Putrajaya',
  'Wilayah Persekutuan Putrajaya': 'WP Putrajaya',
  'Putrajaya': 'WP Putrajaya',
  'Penang': 'Pulau Pinang',
  'Malacca': 'Melaka',
};

export function normalizeMalaysianState(raw) {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (MALAYSIAN_STATES.includes(trimmed)) return trimmed;
  if (GOOGLE_STATE_ALIASES[trimmed]) return GOOGLE_STATE_ALIASES[trimmed];
  return null;
}
