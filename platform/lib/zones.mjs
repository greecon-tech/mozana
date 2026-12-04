// Approximate centroids of Tirana-area neighbourhoods. Used ONLY to rank proximity (not for navigation).
export const ZONES = [
  { id: 'qendra', name: 'Qendra (Sheshi Skënderbej)', lat: 41.3275, lng: 19.8189 },
  { id: 'blloku', name: 'Blloku', lat: 41.3200, lng: 19.8138 },
  { id: 'komuna-parisit', name: 'Komuna e Parisit', lat: 41.3233, lng: 19.8031 },
  { id: 'liqeni', name: 'Liqeni i Tiranës / Parku i Madh', lat: 41.3128, lng: 19.8225 },
  { id: '21-dhjetori', name: '21 Dhjetori', lat: 41.3350, lng: 19.8110 },
  { id: 'don-bosko', name: 'Don Bosko', lat: 41.3365, lng: 19.7940 },
  { id: 'kombinat', name: 'Kombinat', lat: 41.3150, lng: 19.7700 },
  { id: 'ali-demi', name: 'Ali Demi', lat: 41.3320, lng: 19.8390 },
  { id: 'selite', name: 'Selitë', lat: 41.3105, lng: 19.8500 },
  { id: 'sauk', name: 'Sauk', lat: 41.2965, lng: 19.7790 },
  { id: 'yzberisht', name: 'Yzberisht', lat: 41.3400, lng: 19.7580 },
  { id: 'laprake', name: 'Laprakë', lat: 41.3480, lng: 19.7880 },
  { id: 'kamez', name: 'Kamëz', lat: 41.3836, lng: 19.7600 },
  { id: 'vore', name: 'Vorë', lat: 41.3920, lng: 19.6500 },
  { id: 'durres', name: 'Durrës', lat: 41.3231, lng: 19.4417 },
  { id: 'tjeter', name: 'Tjetër (Tiranë e Madhe)', lat: 41.3275, lng: 19.8189 },
];
export const ZONE_IDS = new Set(ZONES.map((z) => z.id));
const BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z]));

export function distanceKm(a, b) {
  const A = BY_ID[a], B = BY_ID[b];
  if (!A || !B) return 12;
  if (a === b) return 0.5;
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(B.lat - A.lat), dLng = rad(B.lng - A.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(A.lat)) * Math.cos(rad(B.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.35; // 1.35 = rough road-vs-straight-line factor
}
// minutes by road in city traffic (≈22 km/h) plus a 10-minute buffer
export const travelMinutes = (a, b) => Math.round((distanceKm(a, b) / 22) * 60 + 10);
