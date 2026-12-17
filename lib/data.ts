// Road network, charging stations and vehicles for the Bengaluru - Mysuru region (Karnataka).
// Distances are approximate road km; prices are illustrative Rs/kWh. Replace with real data / an API later.

export interface PlaceNode { id: string; name: string; lat: number; lon: number }
export interface RoadEdge { a: string; b: string; km: number; speed: number; road: string }
export interface Station {
  id: string; name: string; operator: string; node: string;
  pricePerKwh: number; kw: number; sessionFee: number;
  rating: number; reviews: number; renewablePct: number; connectors: string[];
}
export interface Vehicle { id: string; name: string; batteryKwh: number; kwhPerKm: number; maxChargeKw: number }

export const NODES: PlaceNode[] = [
  { id: 'bengaluru', name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { id: 'ramanagara', name: 'Ramanagara', lat: 12.7157, lon: 77.281 },
  { id: 'channapatna', name: 'Channapatna', lat: 12.6514, lon: 77.2067 },
  { id: 'maddur', name: 'Maddur', lat: 12.5846, lon: 77.0443 },
  { id: 'mandya', name: 'Mandya', lat: 12.5218, lon: 76.8951 },
  { id: 'srirangapatna', name: 'Srirangapatna', lat: 12.4181, lon: 76.6944 },
  { id: 'mysuru', name: 'Mysuru', lat: 12.2958, lon: 76.6394 },
  { id: 'kanakapura', name: 'Kanakapura', lat: 12.546, lon: 77.418 },
  { id: 'malavalli', name: 'Malavalli', lat: 12.387, lon: 77.063 },
  { id: 'nelamangala', name: 'Nelamangala', lat: 13.099, lon: 77.391 },
  { id: 'kunigal', name: 'Kunigal', lat: 13.023, lon: 77.023 },
  { id: 'tumakuru', name: 'Tumakuru', lat: 13.3392, lon: 77.114 },
  { id: 'nagamangala', name: 'Nagamangala', lat: 12.82, lon: 76.757 },
  { id: 'channarayapatna', name: 'Channarayapatna', lat: 12.904, lon: 76.388 },
  { id: 'hassan', name: 'Hassan', lat: 13.0072, lon: 76.1004 },
  { id: 'kollegal', name: 'Kollegal', lat: 12.154, lon: 77.112 },
  { id: 'chamarajanagar', name: 'Chamarajanagar', lat: 11.9261, lon: 76.9437 },
];

export const EDGES: RoadEdge[] = [
  // Bengaluru - Mysuru expressway / NH275 corridor
  { a: 'bengaluru', b: 'ramanagara', km: 48, speed: 80, road: 'Expressway' },
  { a: 'ramanagara', b: 'channapatna', km: 17, speed: 80, road: 'Expressway' },
  { a: 'channapatna', b: 'maddur', km: 30, speed: 80, road: 'Expressway' },
  { a: 'maddur', b: 'mandya', km: 20, speed: 70, road: 'Expressway' },
  { a: 'mandya', b: 'srirangapatna', km: 18, speed: 60, road: 'NH275' },
  { a: 'srirangapatna', b: 'mysuru', km: 14, speed: 50, road: 'NH275' },
  // Southern alternative via Kanakapura / Malavalli
  { a: 'bengaluru', b: 'kanakapura', km: 55, speed: 55, road: 'SH3' },
  { a: 'kanakapura', b: 'channapatna', km: 45, speed: 50, road: 'State road' },
  { a: 'kanakapura', b: 'malavalli', km: 65, speed: 50, road: 'State road' },
  { a: 'malavalli', b: 'maddur', km: 25, speed: 50, road: 'State road' },
  { a: 'malavalli', b: 'mysuru', km: 55, speed: 55, road: 'SH33' },
  // Northern alternative via Nelamangala / Kunigal
  { a: 'bengaluru', b: 'nelamangala', km: 25, speed: 70, road: 'NH48' },
  { a: 'nelamangala', b: 'tumakuru', km: 45, speed: 75, road: 'NH48' },
  { a: 'nelamangala', b: 'kunigal', km: 50, speed: 70, road: 'NH75' },
  { a: 'tumakuru', b: 'kunigal', km: 35, speed: 55, road: 'State road' },
  { a: 'kunigal', b: 'nagamangala', km: 45, speed: 50, road: 'State road' },
  { a: 'nagamangala', b: 'mandya', km: 50, speed: 55, road: 'State road' },
  { a: 'nagamangala', b: 'channarayapatna', km: 60, speed: 55, road: 'State road' },
  { a: 'kunigal', b: 'channarayapatna', km: 80, speed: 65, road: 'NH75' },
  { a: 'channarayapatna', b: 'hassan', km: 50, speed: 65, road: 'NH75' },
  { a: 'hassan', b: 'mysuru', km: 118, speed: 65, road: 'NH373' },
  // South of Mysuru
  { a: 'malavalli', b: 'kollegal', km: 55, speed: 50, road: 'State road' },
  { a: 'kollegal', b: 'chamarajanagar', km: 55, speed: 55, road: 'State road' },
  { a: 'mysuru', b: 'chamarajanagar', km: 60, speed: 60, road: 'NH766' },
];

export const STATIONS: Station[] = [
  { id: 's01', name: 'EV Power Hub', operator: 'Power Hub', node: 'bengaluru', pricePerKwh: 20, kw: 50, sessionFee: 10, rating: 4.5, reviews: 120, renewablePct: 40, connectors: ['CCS2', 'Type 2'] },
  { id: 's02', name: 'ChargeZone Silk Board', operator: 'ChargeZone', node: 'bengaluru', pricePerKwh: 24, kw: 120, sessionFee: 15, rating: 4.6, reviews: 210, renewablePct: 30, connectors: ['CCS2', 'CHAdeMO'] },
  { id: 's03', name: 'Bidadi GreenCharge Station', operator: 'GreenCharge', node: 'ramanagara', pricePerKwh: 15, kw: 30, sessionFee: 0, rating: 4.3, reviews: 89, renewablePct: 80, connectors: ['CCS2', 'Type 2'] },
  { id: 's04', name: 'Ramanagara FastVolt', operator: 'FastVolt', node: 'ramanagara', pricePerKwh: 23, kw: 120, sessionFee: 20, rating: 4.2, reviews: 64, renewablePct: 25, connectors: ['CCS2'] },
  { id: 's05', name: 'ChargeZone Channapatna', operator: 'ChargeZone', node: 'channapatna', pricePerKwh: 22, kw: 60, sessionFee: 10, rating: 4.6, reviews: 210, renewablePct: 35, connectors: ['CCS2', 'Type 2'] },
  { id: 's06', name: 'Maddur EVolt Stop', operator: 'EVolt', node: 'maddur', pricePerKwh: 19, kw: 60, sessionFee: 10, rating: 4.1, reviews: 52, renewablePct: 45, connectors: ['CCS2'] },
  { id: 's07', name: 'Mandya AgriVolt', operator: 'AgriVolt', node: 'mandya', pricePerKwh: 16, kw: 30, sessionFee: 0, rating: 4.0, reviews: 41, renewablePct: 60, connectors: ['CCS2', 'Type 2'] },
  { id: 's08', name: 'Riverside Charge', operator: 'Riverside', node: 'srirangapatna', pricePerKwh: 21, kw: 50, sessionFee: 10, rating: 4.2, reviews: 33, renewablePct: 40, connectors: ['CCS2'] },
  { id: 's09', name: 'Mysuru Palace Plug', operator: 'Palace Plug', node: 'mysuru', pricePerKwh: 20, kw: 60, sessionFee: 10, rating: 4.4, reviews: 150, renewablePct: 50, connectors: ['CCS2', 'Type 2'] },
  { id: 's10', name: 'Mysuru EcoHub', operator: 'EcoHub', node: 'mysuru', pricePerKwh: 17, kw: 22, sessionFee: 0, rating: 4.5, reviews: 97, renewablePct: 90, connectors: ['Type 2'] },
  { id: 's11', name: 'Kanakapura Rural Volt', operator: 'Rural Volt', node: 'kanakapura', pricePerKwh: 13, kw: 22, sessionFee: 0, rating: 3.9, reviews: 18, renewablePct: 70, connectors: ['Type 2'] },
  { id: 's12', name: 'Malavalli GreenGrid', operator: 'GreenGrid', node: 'malavalli', pricePerKwh: 14, kw: 30, sessionFee: 0, rating: 4.0, reviews: 25, renewablePct: 85, connectors: ['CCS2', 'Type 2'] },
  { id: 's13', name: 'Nelamangala Highway Hub', operator: 'Highway Hub', node: 'nelamangala', pricePerKwh: 21, kw: 120, sessionFee: 15, rating: 4.4, reviews: 130, renewablePct: 30, connectors: ['CCS2', 'CHAdeMO'] },
  { id: 's14', name: 'Tumakuru PowerStop', operator: 'PowerStop', node: 'tumakuru', pricePerKwh: 18, kw: 60, sessionFee: 10, rating: 4.1, reviews: 58, renewablePct: 40, connectors: ['CCS2'] },
  { id: 's15', name: 'Kunigal EV Dhaba', operator: 'EV Dhaba', node: 'kunigal', pricePerKwh: 17, kw: 30, sessionFee: 0, rating: 4.0, reviews: 22, renewablePct: 55, connectors: ['CCS2', 'Type 2'] },
  { id: 's16', name: 'Nagamangala Volt', operator: 'Volt', node: 'nagamangala', pricePerKwh: 18, kw: 22, sessionFee: 0, rating: 3.8, reviews: 12, renewablePct: 50, connectors: ['Type 2'] },
  { id: 's17', name: 'ChargeNest Channarayapatna', operator: 'ChargeNest', node: 'channarayapatna', pricePerKwh: 19, kw: 50, sessionFee: 10, rating: 4.1, reviews: 29, renewablePct: 45, connectors: ['CCS2'] },
  { id: 's18', name: 'Hoysala Charge Hassan', operator: 'Hoysala', node: 'hassan', pricePerKwh: 19, kw: 60, sessionFee: 10, rating: 4.3, reviews: 77, renewablePct: 50, connectors: ['CCS2', 'Type 2'] },
  { id: 's19', name: 'Kollegal SilkVolt', operator: 'SilkVolt', node: 'kollegal', pricePerKwh: 16, kw: 30, sessionFee: 0, rating: 3.9, reviews: 15, renewablePct: 65, connectors: ['CCS2'] },
  { id: 's20', name: 'Gateway Charge', operator: 'Gateway', node: 'chamarajanagar', pricePerKwh: 18, kw: 50, sessionFee: 10, rating: 4.0, reviews: 31, renewablePct: 55, connectors: ['CCS2', 'Type 2'] },
];

export const VEHICLES: Vehicle[] = [
  { id: 'nexon', name: 'Tata Nexon EV Max (40.5 kWh)', batteryKwh: 40.5, kwhPerKm: 0.14, maxChargeKw: 50 },
  { id: 'tiago', name: 'Tata Tiago EV (24 kWh)', batteryKwh: 24, kwhPerKm: 0.11, maxChargeKw: 25 },
  { id: 'xuv400', name: 'Mahindra XUV400 (39.4 kWh)', batteryKwh: 39.4, kwhPerKm: 0.15, maxChargeKw: 50 },
  { id: 'zs', name: 'MG ZS EV (50.3 kWh)', batteryKwh: 50.3, kwhPerKm: 0.17, maxChargeKw: 75 },
  { id: 'atto3', name: 'BYD Atto 3 (60.5 kWh)', batteryKwh: 60.5, kwhPerKm: 0.17, maxChargeKw: 88 },
];

const ALIASES: Record<string, string> = {
  bangalore: 'bengaluru', blr: 'bengaluru', bengalore: 'bengaluru',
  mysore: 'mysuru', tumkur: 'tumakuru', chamrajnagar: 'chamarajanagar', chamarajnagar: 'chamarajanagar',
  channarayapattana: 'channarayapatna', seringapatam: 'srirangapatna', kanakpura: 'kanakapura',
};
export const PLACE_ALIASES = ALIASES;

export const getNode = (id: string) => NODES.find((n) => n.id === id);
export const getVehicle = (id: string) => VEHICLES.find((v) => v.id === id);
export const getStation = (id: string) => STATIONS.find((s) => s.id === id);

/** Resolve free text ("Bangalore", "mysuru", id) to a node, or null. */
export function resolvePlace(q: string): PlaceNode | null {
  const s = (q || '').toLowerCase().trim();
  if (!s) return null;
  const id = ALIASES[s] ?? s;
  const exact = NODES.find((n) => n.id === id || n.name.toLowerCase() === id);
  if (exact) return exact;
  return NODES.find((n) => n.name.toLowerCase().startsWith(id) || id.startsWith(n.id)) ?? null;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
