// Road network, charging stations and EV models.
//
// IMPORTANT - DATA HONESTY: everything here is SAMPLE data. Coordinates are real (approximate),
// but road distances are ESTIMATED from straight-line distance x a road factor (unless an explicit km is given),
// and station prices / power / availability are generated sample values, NOT live data.
// Replace this file (or `getStations()`) with a live source (e.g. OpenChargeMap + an OSRM/Google routing API) for production.

export type NodeKind = 'district' | 'city' | 'town' | 'hub';
export interface PlaceNode {
  id: string; name: string; lat: number; lon: number;
  kind: NodeKind; state: string; district?: string; // district = Karnataka district this HQ/town represents
}
export interface RoadEdge { a: string; b: string; km: number; speed: number; road: string; terrain: number }
export interface Station {
  id: string; name: string; operator: string; node: string;
  pricePerKwh: number; kw: number; sessionFee: number;
  rating: number; reviews: number; renewablePct: number; connectors: string[];
  status: 'available' | 'maintenance';
  source: 'sample'; // no live API is connected
}
export interface Vehicle {
  id: string; name: string; batteryKwh: number; kwhPerKm: number; maxChargeKw: number; connector: string;
}

// ---------------------------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------------------------
const K = 'Karnataka';
type N = [string, string, number, number, NodeKind, string, string?];
const NODE_ROWS: N[] = [
  // --- 31 Karnataka districts (district headquarters) ---
  ['bengaluru', 'Bengaluru', 12.9716, 77.5946, 'district', K, 'Bengaluru Urban'],
  ['doddaballapura', 'Doddaballapura', 13.2957, 77.5373, 'district', K, 'Bengaluru Rural'],
  ['ramanagara', 'Ramanagara', 12.7157, 77.281, 'district', K, 'Ramanagara'],
  ['chikkaballapura', 'Chikkaballapura', 13.4355, 77.7315, 'district', K, 'Chikkaballapura'],
  ['kolar', 'Kolar', 13.1362, 78.1292, 'district', K, 'Kolar'],
  ['tumakuru', 'Tumakuru', 13.3392, 77.114, 'district', K, 'Tumakuru'],
  ['mandya', 'Mandya', 12.5218, 76.8951, 'district', K, 'Mandya'],
  ['mysuru', 'Mysuru', 12.2958, 76.6394, 'district', K, 'Mysuru'],
  ['chamarajanagar', 'Chamarajanagar', 11.9261, 76.9437, 'district', K, 'Chamarajanagar'],
  ['hassan', 'Hassan', 13.0072, 76.1004, 'district', K, 'Hassan'],
  ['chikkamagaluru', 'Chikkamagaluru', 13.3161, 75.772, 'district', K, 'Chikkamagaluru'],
  ['madikeri', 'Madikeri', 12.4244, 75.7382, 'district', K, 'Kodagu'],
  ['mangaluru', 'Mangaluru', 12.9141, 74.856, 'district', K, 'Dakshina Kannada'],
  ['udupi', 'Udupi', 13.3409, 74.7421, 'district', K, 'Udupi'],
  ['shivamogga', 'Shivamogga', 13.9299, 75.5681, 'district', K, 'Shivamogga'],
  ['davanagere', 'Davanagere', 14.4644, 75.9218, 'district', K, 'Davanagere'],
  ['chitradurga', 'Chitradurga', 14.2251, 76.398, 'district', K, 'Chitradurga'],
  ['ballari', 'Ballari', 15.1394, 76.9214, 'district', K, 'Ballari'],
  ['hosapete', 'Hosapete', 15.2689, 76.3871, 'district', K, 'Vijayanagara'],
  ['koppal', 'Koppal', 15.35, 76.1548, 'district', K, 'Koppal'],
  ['raichur', 'Raichur', 16.2076, 77.3463, 'district', K, 'Raichur'],
  ['yadgir', 'Yadgir', 16.77, 77.138, 'district', K, 'Yadgir'],
  ['kalaburagi', 'Kalaburagi', 17.3297, 76.8343, 'district', K, 'Kalaburagi'],
  ['bidar', 'Bidar', 17.9104, 77.5199, 'district', K, 'Bidar'],
  ['vijayapura', 'Vijayapura', 16.8302, 75.71, 'district', K, 'Vijayapura'],
  ['bagalkote', 'Bagalkote', 16.1691, 75.6615, 'district', K, 'Bagalkote'],
  ['belagavi', 'Belagavi', 15.8497, 74.4977, 'district', K, 'Belagavi'],
  ['dharwad', 'Dharwad', 15.4589, 75.0078, 'district', K, 'Dharwad'],
  ['gadag', 'Gadag', 15.4166, 75.619, 'district', K, 'Gadag'],
  ['haveri', 'Haveri', 14.7951, 75.4044, 'district', K, 'Haveri'],
  ['karwar', 'Karwar', 14.8139, 74.1297, 'district', K, 'Uttara Kannada'],
  // --- Karnataka towns / highway waypoints ---
  ['channapatna', 'Channapatna', 12.6514, 77.2067, 'town', K, 'Ramanagara'],
  ['maddur', 'Maddur', 12.5846, 77.0443, 'town', K, 'Mandya'],
  ['srirangapatna', 'Srirangapatna', 12.4181, 76.6944, 'town', K, 'Mandya'],
  ['kanakapura', 'Kanakapura', 12.546, 77.418, 'town', K, 'Ramanagara'],
  ['malavalli', 'Malavalli', 12.387, 77.063, 'town', K, 'Mandya'],
  ['nelamangala', 'Nelamangala', 13.099, 77.391, 'town', K, 'Bengaluru Rural'],
  ['kunigal', 'Kunigal', 13.023, 77.023, 'town', K, 'Tumakuru'],
  ['nagamangala', 'Nagamangala', 12.82, 76.757, 'town', K, 'Mandya'],
  ['channarayapatna', 'Channarayapatna', 12.904, 76.388, 'town', K, 'Hassan'],
  ['kollegal', 'Kollegal', 12.154, 77.112, 'town', K, 'Chamarajanagar'],
  ['sakleshpur', 'Sakleshpur', 12.9442, 75.7843, 'hub', K, 'Hassan'],
  ['kundapura', 'Kundapura', 13.627, 74.69, 'hub', K, 'Udupi'],
  ['honnavar', 'Honnavar', 14.28, 74.444, 'hub', K, 'Uttara Kannada'],
  ['gokak', 'Gokak', 16.1667, 74.8333, 'hub', K, 'Belagavi'],
  ['sindhanur', 'Sindhanur', 15.77, 76.76, 'hub', K, 'Raichur'],
  // --- Tamil Nadu ---
  ['hosur', 'Hosur', 12.7409, 77.8253, 'town', 'Tamil Nadu'],
  ['krishnagiri', 'Krishnagiri', 12.5186, 78.2137, 'town', 'Tamil Nadu'],
  ['vellore', 'Vellore', 12.9165, 79.1325, 'city', 'Tamil Nadu'],
  ['chennai', 'Chennai', 13.0827, 80.2707, 'city', 'Tamil Nadu'],
  ['chengalpattu', 'Chengalpattu', 12.6819, 79.9888, 'hub', 'Tamil Nadu'],
  ['villupuram', 'Villupuram', 11.9401, 79.4861, 'town', 'Tamil Nadu'],
  ['perambalur', 'Perambalur', 11.2342, 78.8807, 'hub', 'Tamil Nadu'],
  ['tiruchirappalli', 'Tiruchirappalli', 10.7905, 78.7047, 'city', 'Tamil Nadu'],
  ['salem', 'Salem', 11.6643, 78.146, 'city', 'Tamil Nadu'],
  ['erode', 'Erode', 11.341, 77.7172, 'town', 'Tamil Nadu'],
  ['karur', 'Karur', 10.9601, 78.0766, 'hub', 'Tamil Nadu'],
  ['dindigul', 'Dindigul', 10.3673, 77.9803, 'town', 'Tamil Nadu'],
  ['madurai', 'Madurai', 9.9252, 78.1198, 'city', 'Tamil Nadu'],
  ['coimbatore', 'Coimbatore', 11.0168, 76.9558, 'city', 'Tamil Nadu'],
  ['satyamangalam', 'Satyamangalam', 11.5053, 77.2381, 'hub', 'Tamil Nadu'],
  ['ooty', 'Ooty', 11.4102, 76.695, 'town', 'Tamil Nadu'],
  // --- Kerala ---
  ['palakkad', 'Palakkad', 10.7867, 76.6548, 'town', 'Kerala'],
  ['thrissur', 'Thrissur', 10.5276, 76.2144, 'city', 'Kerala'],
  ['kochi', 'Kochi', 9.9312, 76.2673, 'city', 'Kerala'],
  ['kollam', 'Kollam', 8.8932, 76.6141, 'town', 'Kerala'],
  ['thiruvananthapuram', 'Thiruvananthapuram', 8.5241, 76.9366, 'city', 'Kerala'],
  ['kalpetta', 'Kalpetta', 11.6085, 76.083, 'town', 'Kerala'],
  ['kozhikode', 'Kozhikode', 11.2588, 75.7804, 'city', 'Kerala'],
  ['kannur', 'Kannur', 11.8745, 75.3704, 'town', 'Kerala'],
  ['kasaragod', 'Kasaragod', 12.4996, 74.9869, 'town', 'Kerala'],
  // --- Goa / Maharashtra ---
  ['panaji', 'Panaji', 15.4909, 73.8278, 'city', 'Goa'],
  ['kolhapur', 'Kolhapur', 16.705, 74.2433, 'city', 'Maharashtra'],
  ['satara', 'Satara', 17.6805, 74.0183, 'town', 'Maharashtra'],
  ['pune', 'Pune', 18.5204, 73.8567, 'city', 'Maharashtra'],
  ['mumbai', 'Mumbai', 19.076, 72.8777, 'city', 'Maharashtra'],
  ['indapur', 'Indapur', 18.1167, 75.0333, 'hub', 'Maharashtra'],
  ['solapur', 'Solapur', 17.6599, 75.9064, 'city', 'Maharashtra'],
  // --- Telangana / Andhra Pradesh ---
  ['hyderabad', 'Hyderabad', 17.385, 78.4867, 'city', 'Telangana'],
  ['mahabubnagar', 'Mahabubnagar', 16.7488, 77.9855, 'hub', 'Telangana'],
  ['suryapet', 'Suryapet', 17.1405, 79.6236, 'hub', 'Telangana'],
  ['kurnool', 'Kurnool', 15.8281, 78.0373, 'city', 'Andhra Pradesh'],
  ['adoni', 'Adoni', 15.6322, 77.2728, 'hub', 'Andhra Pradesh'],
  ['anantapur', 'Anantapur', 14.6819, 77.6006, 'town', 'Andhra Pradesh'],
  ['hindupur', 'Hindupur', 13.8283, 77.4914, 'hub', 'Andhra Pradesh'],
  ['tirupati', 'Tirupati', 13.6288, 79.4192, 'city', 'Andhra Pradesh'],
  ['vijayawada', 'Vijayawada', 16.5062, 80.648, 'city', 'Andhra Pradesh'],
  ['ongole', 'Ongole', 15.5057, 80.0499, 'hub', 'Andhra Pradesh'],
  ['nellore', 'Nellore', 14.4426, 79.9865, 'town', 'Andhra Pradesh'],
  ['sullurpeta', 'Sullurpeta', 13.7, 80.02, 'hub', 'Andhra Pradesh'],
];
export const NODES: PlaceNode[] = NODE_ROWS.map(([id, name, lat, lon, kind, state, district]) => ({ id, name, lat, lon, kind, state, district }));

export const STATE_ORDER = ['Karnataka', 'Tamil Nadu', 'Kerala', 'Andhra Pradesh', 'Telangana', 'Maharashtra', 'Goa'];
export const KARNATAKA_DISTRICTS = NODES.filter((n) => n.kind === 'district');

export const getNode = (id: string) => NODES.find((n) => n.id === id);
export const placeLabel = (n: PlaceNode) => (n.kind === 'district' && n.district && n.district !== n.name ? `${n.name} (${n.district})` : n.name);

// ---------------------------------------------------------------------------------------------
// Roads
// ---------------------------------------------------------------------------------------------
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

type RoadType = 'EXP' | 'NH' | 'SH' | 'GHAT';
const ROAD: Record<RoadType, { label: string; speed: number; factor: number; terrain: number }> = {
  EXP: { label: 'Expressway', speed: 80, factor: 1.12, terrain: 1 },
  NH: { label: 'National Highway', speed: 65, factor: 1.2, terrain: 1 },
  SH: { label: 'State Highway', speed: 50, factor: 1.28, terrain: 1 },
  GHAT: { label: 'Ghat road', speed: 35, factor: 1.3, terrain: 1.15 }, // hills: ~15% more energy
};

// [a, b, roadType, explicitKm?]  (km is estimated from coordinates when omitted)
type E = [string, string, RoadType, number?];
const EDGE_ROWS: E[] = [
  // Bengaluru - Mysuru expressway corridor (explicit km)
  ['bengaluru', 'ramanagara', 'EXP', 48], ['ramanagara', 'channapatna', 'EXP', 15], ['channapatna', 'maddur', 'EXP', 28],
  ['maddur', 'mandya', 'EXP', 20], ['mandya', 'srirangapatna', 'NH', 26], ['srirangapatna', 'mysuru', 'NH', 15],
  // southern alternative
  ['bengaluru', 'kanakapura', 'SH', 55], ['kanakapura', 'channapatna', 'SH', 45], ['kanakapura', 'malavalli', 'SH', 65],
  ['malavalli', 'maddur', 'SH', 25], ['malavalli', 'mysuru', 'SH', 55],
  // northern alternative
  ['bengaluru', 'nelamangala', 'NH', 28], ['nelamangala', 'tumakuru', 'NH', 45], ['nelamangala', 'kunigal', 'NH', 50],
  ['tumakuru', 'kunigal', 'SH', 42], ['kunigal', 'nagamangala', 'SH', 45], ['nagamangala', 'mandya', 'SH', 50],
  ['nagamangala', 'channarayapatna', 'SH', 60], ['kunigal', 'channarayapatna', 'NH', 80], ['channarayapatna', 'hassan', 'NH', 50],
  ['hassan', 'mysuru', 'NH', 118],
  ['malavalli', 'kollegal', 'SH', 40], ['kollegal', 'chamarajanagar', 'SH', 55], ['mysuru', 'chamarajanagar', 'NH', 60],
  // Karnataka districts
  ['bengaluru', 'doddaballapura', 'NH'], ['doddaballapura', 'chikkaballapura', 'NH'], ['bengaluru', 'chikkaballapura', 'NH'],
  ['chikkaballapura', 'kolar', 'SH'], ['bengaluru', 'kolar', 'NH', 70], ['doddaballapura', 'nelamangala', 'SH'], ['doddaballapura', 'tumakuru', 'SH'],
  ['tumakuru', 'chitradurga', 'NH', 135], ['chitradurga', 'davanagere', 'NH', 68], ['davanagere', 'haveri', 'NH', 78],
  ['haveri', 'dharwad', 'NH', 95], ['dharwad', 'belagavi', 'NH', 78], ['chitradurga', 'hosapete', 'NH', 135],
  ['davanagere', 'shivamogga', 'NH', 90], ['hosapete', 'ballari', 'NH', 62], ['hosapete', 'koppal', 'NH', 36],
  ['koppal', 'gadag', 'NH', 65], ['gadag', 'dharwad', 'NH', 75], ['gadag', 'haveri', 'SH', 80], ['gadag', 'bagalkote', 'NH', 100],
  ['bagalkote', 'vijayapura', 'NH', 85], ['vijayapura', 'kalaburagi', 'NH', 160], ['kalaburagi', 'yadgir', 'NH', 85],
  ['yadgir', 'raichur', 'NH', 90], ['raichur', 'ballari', 'NH', 145], ['raichur', 'sindhanur', 'NH'], ['sindhanur', 'koppal', 'SH'],
  ['kalaburagi', 'bidar', 'NH', 140], ['belagavi', 'gokak', 'NH', 62], ['gokak', 'bagalkote', 'SH', 105],
  ['hassan', 'chikkamagaluru', 'NH', 70], ['chikkamagaluru', 'shivamogga', 'NH', 100], ['hassan', 'sakleshpur', 'NH', 40],
  ['sakleshpur', 'mangaluru', 'GHAT', 130], ['chikkamagaluru', 'mangaluru', 'GHAT', 150], ['chikkamagaluru', 'udupi', 'GHAT', 125],
  ['mangaluru', 'udupi', 'NH', 60], ['udupi', 'kundapura', 'NH', 36], ['kundapura', 'honnavar', 'NH', 85], ['honnavar', 'karwar', 'NH', 90],
  ['mysuru', 'madikeri', 'SH', 120], ['madikeri', 'mangaluru', 'GHAT', 135], ['dharwad', 'karwar', 'GHAT', 150],
  ['karwar', 'panaji', 'NH', 100], ['belagavi', 'panaji', 'GHAT', 125], ['belagavi', 'karwar', 'GHAT', 145],
  // Tamil Nadu / Andhra / Telangana / Kerala / Maharashtra / Goa
  ['bengaluru', 'hosur', 'NH', 42], ['hosur', 'krishnagiri', 'NH', 48], ['krishnagiri', 'vellore', 'NH', 120], ['vellore', 'chennai', 'NH', 135],
  ['kolar', 'vellore', 'SH', 140], ['vellore', 'tirupati', 'SH', 120], ['tirupati', 'chennai', 'NH', 135], ['chennai', 'chengalpattu', 'NH', 60],
  ['chengalpattu', 'villupuram', 'NH', 110], ['villupuram', 'perambalur', 'NH', 120], ['perambalur', 'tiruchirappalli', 'NH', 60],
  ['krishnagiri', 'salem', 'NH', 110], ['salem', 'erode', 'NH', 65], ['erode', 'coimbatore', 'NH', 100], ['salem', 'karur', 'NH', 85],
  ['karur', 'dindigul', 'NH', 75], ['dindigul', 'madurai', 'NH', 65], ['karur', 'tiruchirappalli', 'NH', 80], ['tiruchirappalli', 'madurai', 'NH', 135],
  ['chamarajanagar', 'satyamangalam', 'SH', 70], ['satyamangalam', 'erode', 'SH', 68], ['mysuru', 'ooty', 'GHAT', 125], ['ooty', 'coimbatore', 'GHAT', 85],
  ['mysuru', 'kalpetta', 'GHAT', 120], ['kalpetta', 'kozhikode', 'GHAT', 70], ['kozhikode', 'thrissur', 'NH', 120], ['kozhikode', 'kannur', 'NH', 93],
  ['kannur', 'kasaragod', 'NH', 92], ['kasaragod', 'mangaluru', 'NH', 55], ['coimbatore', 'palakkad', 'NH', 55], ['palakkad', 'thrissur', 'NH', 70],
  ['thrissur', 'kochi', 'NH', 80], ['kochi', 'kollam', 'NH', 140], ['kollam', 'thiruvananthapuram', 'NH', 65],
  ['belagavi', 'kolhapur', 'NH', 115], ['kolhapur', 'satara', 'NH', 120], ['satara', 'pune', 'NH', 110], ['pune', 'mumbai', 'EXP', 150],
  ['pune', 'indapur', 'NH', 145], ['indapur', 'solapur', 'NH', 125], ['vijayapura', 'solapur', 'NH', 100], ['kalaburagi', 'solapur', 'NH', 130],
  ['bidar', 'hyderabad', 'NH', 140], ['hyderabad', 'mahabubnagar', 'NH', 100], ['mahabubnagar', 'kurnool', 'NH', 120], ['kurnool', 'adoni', 'NH', 95],
  ['adoni', 'ballari', 'NH', 80], ['adoni', 'raichur', 'SH', 90], ['kurnool', 'anantapur', 'NH', 140], ['anantapur', 'hindupur', 'NH', 100],
  ['hindupur', 'bengaluru', 'NH', 105], ['hindupur', 'chikkaballapura', 'SH', 65], ['anantapur', 'ballari', 'SH', 100],
  ['hyderabad', 'suryapet', 'NH', 135], ['suryapet', 'vijayawada', 'NH', 140], ['vijayawada', 'ongole', 'NH', 140], ['ongole', 'nellore', 'NH', 130],
  ['nellore', 'sullurpeta', 'NH', 95], ['sullurpeta', 'chennai', 'NH', 75],
];

export const EDGES: RoadEdge[] = EDGE_ROWS.map(([a, b, t, km]) => {
  const na = getNode(a), nb = getNode(b);
  if (!na || !nb) throw new Error(`Bad edge ${a}-${b}`);
  const r = ROAD[t];
  const dist = km ?? Math.round(haversineKm(na.lat, na.lon, nb.lat, nb.lon) * r.factor);
  return { a, b, km: dist, speed: r.speed, road: r.label, terrain: r.terrain };
});

// ---------------------------------------------------------------------------------------------
// Charging stations (SAMPLE data)
// ---------------------------------------------------------------------------------------------
type S = Omit<Station, 'status' | 'source'> & { status?: Station['status'] };
const BASE_STATIONS: S[] = [
  { id: 's01', name: 'EV Power Hub', operator: 'Power Hub', node: 'bengaluru', pricePerKwh: 20, kw: 50, sessionFee: 10, rating: 4.5, reviews: 120, renewablePct: 40, connectors: ['CCS2', 'Type 2'] },
  { id: 's02', name: 'ChargeZone Silk Board', operator: 'ChargeZone', node: 'bengaluru', pricePerKwh: 24, kw: 120, sessionFee: 15, rating: 4.6, reviews: 210, renewablePct: 30, connectors: ['CCS2', 'CHAdeMO'] },
  { id: 's03', name: 'Bidadi GreenCharge Station', operator: 'GreenCharge', node: 'ramanagara', pricePerKwh: 15, kw: 30, sessionFee: 0, rating: 4.3, reviews: 89, renewablePct: 80, connectors: ['CCS2', 'Type 2'] },
  { id: 's04', name: 'Ramanagara FastVolt', operator: 'FastVolt', node: 'ramanagara', pricePerKwh: 23, kw: 120, sessionFee: 20, rating: 4.2, reviews: 64, renewablePct: 25, connectors: ['CCS2'], status: 'maintenance' },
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

function hash(s: string) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}
const OPS = ['VoltGrid', 'GreenPlug', 'HighwayCharge', 'Urja Hub', 'ChargeBay', 'EcoVolt', 'SparkPoint', 'AmpStation'];

function buildStations(): Station[] {
  const out: Station[] = BASE_STATIONS.map((s) => ({ ...s, status: s.status ?? 'available', source: 'sample' as const }));
  for (const node of NODES) {
    const have = out.filter((s) => s.node === node.id).length;
    const target = node.kind === 'district' || node.kind === 'city' ? 2 : (hash(node.id) % 2) + 1;
    for (let k = have; k < target; k++) {
      const hs = hash(node.id + ':' + k);
      const op = OPS[hs % OPS.length];
      const kw = node.kind === 'hub' ? [30, 60, 60, 120][(hs >>> 3) % 4] : [30, 60, 120, 50][(hs >>> 3) % 4];
      const price = 13 + ((hs >>> 6) % 12) + (kw >= 120 ? 3 : 0);
      const fee = kw >= 60 ? [0, 10, 15, 20][(hs >>> 10) % 4] : [0, 0, 10][(hs >>> 10) % 3];
      out.push({
        id: `g-${node.id}-${k}`, name: `${node.name} ${op} ${kw >= 100 ? 'Fast Hub' : 'EV Charging'}`, operator: op, node: node.id,
        pricePerKwh: price, kw, sessionFee: fee, rating: Math.round((3.6 + ((hs >>> 16) % 13) / 10) * 10) / 10,
        reviews: 8 + ((hs >>> 18) % 250), renewablePct: 20 + ((hs >>> 12) % 75),
        connectors: kw >= 100 ? ['CCS2', 'CHAdeMO'] : kw >= 50 ? ['CCS2', 'Type 2'] : ['Type 2', 'CCS2'],
        // never take a node's only charger offline
        status: target >= 2 && k >= 1 && hs % 13 === 0 ? 'maintenance' : 'available', source: 'sample',
      });
    }
  }
  return out;
}
export const STATIONS: Station[] = buildStations();
export const getStation = (id: string) => STATIONS.find((s) => s.id === id);
export const DATA_SOURCE_NOTE = 'Sample data: station prices, power and availability are illustrative. No live charger API is connected.';

// ---------------------------------------------------------------------------------------------
// Vehicles (approximate real-world planning values - verify with the manufacturer)
// ---------------------------------------------------------------------------------------------
export const VEHICLES: Vehicle[] = [
  { id: 'tiago', name: 'Tata Tiago EV (24 kWh)', batteryKwh: 24, kwhPerKm: 0.11, maxChargeKw: 25, connector: 'CCS2' },
  { id: 'punch', name: 'Tata Punch EV (35 kWh)', batteryKwh: 35, kwhPerKm: 0.13, maxChargeKw: 50, connector: 'CCS2' },
  { id: 'nexon', name: 'Tata Nexon EV Max (40.5 kWh)', batteryKwh: 40.5, kwhPerKm: 0.14, maxChargeKw: 50, connector: 'CCS2' },
  { id: 'curvv', name: 'Tata Curvv EV (45 kWh)', batteryKwh: 45, kwhPerKm: 0.14, maxChargeKw: 70, connector: 'CCS2' },
  { id: 'xuv400', name: 'Mahindra XUV400 (39.4 kWh)', batteryKwh: 39.4, kwhPerKm: 0.15, maxChargeKw: 50, connector: 'CCS2' },
  { id: 'windsor', name: 'MG Windsor EV (38 kWh)', batteryKwh: 38, kwhPerKm: 0.14, maxChargeKw: 45, connector: 'CCS2' },
  { id: 'zs', name: 'MG ZS EV (50.3 kWh)', batteryKwh: 50.3, kwhPerKm: 0.17, maxChargeKw: 75, connector: 'CCS2' },
  { id: 'atto3', name: 'BYD Atto 3 (60.5 kWh)', batteryKwh: 60.5, kwhPerKm: 0.17, maxChargeKw: 88, connector: 'CCS2' },
  { id: 'ioniq5', name: 'Hyundai Ioniq 5 (72.6 kWh)', batteryKwh: 72.6, kwhPerKm: 0.18, maxChargeKw: 150, connector: 'CCS2' },
];
export const getVehicle = (id: string) => VEHICLES.find((v) => v.id === id);
export const vehicleRangeKm = (v: Vehicle) => Math.round(v.batteryKwh / v.kwhPerKm);

// ---------------------------------------------------------------------------------------------
// Place lookup
// ---------------------------------------------------------------------------------------------
const ALIAS_ROWS: [string, string][] = [
  ['bangalore', 'bengaluru'], ['blr', 'bengaluru'], ['bengaluru urban', 'bengaluru'], ['bengaluru rural', 'doddaballapura'], ['bangalore rural', 'doddaballapura'],
  ['mysore', 'mysuru'], ['tumkur', 'tumakuru'], ['chamrajnagar', 'chamarajanagar'], ['chamarajnagar', 'chamarajanagar'],
  ['kodagu', 'madikeri'], ['coorg', 'madikeri'], ['mercara', 'madikeri'], ['dakshina kannada', 'mangaluru'], ['mangalore', 'mangaluru'],
  ['uttara kannada', 'karwar'], ['north kanara', 'karwar'], ['vijayanagara', 'hosapete'], ['hospet', 'hosapete'], ['bellary', 'ballari'],
  ['bagalkot', 'bagalkote'], ['belgaum', 'belagavi'], ['gulbarga', 'kalaburagi'], ['bijapur', 'vijayapura'], ['shimoga', 'shivamogga'],
  ['chikmagalur', 'chikkamagaluru'], ['chikkamagalur', 'chikkamagaluru'], ['chikballapur', 'chikkaballapura'], ['chikkaballapur', 'chikkaballapura'],
  ['davangere', 'davanagere'], ['hubballi', 'dharwad'], ['hubli', 'dharwad'], ['hubballi-dharwad', 'dharwad'], ['bengaluru urban district', 'bengaluru'],
  ['madras', 'chennai'], ['bombay', 'mumbai'], ['poona', 'pune'], ['goa', 'panaji'], ['panjim', 'panaji'], ['cochin', 'kochi'], ['ernakulam', 'kochi'],
  ['trivandrum', 'thiruvananthapuram'], ['trichy', 'tiruchirappalli'], ['tiruchi', 'tiruchirappalli'], ['calicut', 'kozhikode'], ['trichur', 'thrissur'],
  ['udhagamandalam', 'ooty'], ['ootacamund', 'ooty'], ['kovai', 'coimbatore'], ['wayanad', 'kalpetta'], ['karnataka kanakpura', 'kanakapura'], ['kanakpura', 'kanakapura'],
  ['seringapatam', 'srirangapatna'], ['channarayapattana', 'channarayapatna'], ['channapattana', 'channapatna'], ['vizag', 'vijayawada'],
];
export const PLACE_ALIASES: Record<string, string> = Object.fromEntries(ALIAS_ROWS);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Resolve free text ("Bangalore", "kodagu", id) to a node, or null. */
export function resolvePlace(q: string): PlaceNode | null {
  const s = norm(q || '');
  if (!s) return null;
  const direct = PLACE_ALIASES[s] ?? s;
  const exact = NODES.find((n) => n.id === direct || norm(n.name) === direct || (n.district && norm(n.district) === direct));
  return exact ?? null;
}

function lev(a: string, b: string) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
/** "Did you mean ...?" suggestions for unknown place text. */
export function suggestPlaces(q: string, limit = 3): PlaceNode[] {
  const s = norm(q);
  if (!s) return [];
  const scored = NODES.map((n) => {
    const aliases = Object.entries(PLACE_ALIASES).filter(([, id]) => id === n.id).map(([a]) => a);
    const names = [norm(n.name), n.district ? norm(n.district) : '', ...aliases].filter(Boolean);
    const d = Math.min(...names.map((x) => (x.startsWith(s) || s.startsWith(x) ? 0 : lev(s, x))));
    return { n, d };
  }).filter((x) => x.d <= Math.max(2, Math.floor(s.length / 3))).sort((a, b) => a.d - b.d);
  return scored.slice(0, limit).map((x) => x.n);
}
