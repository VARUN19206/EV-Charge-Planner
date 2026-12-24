import { NODES, STATIONS, VEHICLES, EDGES } from '../../../lib/data';

const TEAM = [
  { name: 'Tharun L', usn: '4PM24CS168', c: '#1f63e6' },
  { name: 'Varun H', usn: '4PM24CS175', c: '#16a34a' },
  { name: 'Venkatesh Doranalli', usn: '4PM24CS177', c: '#7c3aed' },
  { name: 'Sultanuddin Badsha Peerzade', usn: '4PM25CS415', c: '#e8590c' },
];

export default function About() {
  return (
    <>
      <h1 className="page-title">About the project</h1>
      <p className="page-sub">Assessment Group 12 · Cheapest-path planner for EV charging stops with charging cost using UCS</p>
      <div className="card">
        <div className="head"><h3>EV Charge Planner — Agentic AI + Uniform Cost Search</h3></div>
        <p className="hint" style={{ marginBottom: 14, fontSize: 14 }}>Group members</p>
        <div className="team">{TEAM.map((m) => <div className="m" key={m.usn}><span className="av" style={{ background: m.c }}>{m.name[0]}</span><div><b>{m.name}</b><span>{m.usn}</span></div></div>)}</div>
      </div>
      <div className="grid2 mt">
        <div className="card">
          <div className="head"><h3>How it works</h3></div>
          <ol className="steps">
            <li><span><b>State.</b> (place, battery level, just-charged). Battery is tracked in 0.5 kWh steps.</span></li>
            <li><span><b>Moves.</b> Drive along a road (uses energy, never below your reserve) or charge at an available station (session fee + ₹/kWh × kWh).</span></li>
            <li><span><b>Uniform Cost Search.</b> A priority queue always expands the cheapest state first, so the first time the destination is popped the plan is optimal for the chosen cost function.</span></li>
            <li><span><b>Three cost functions.</b> Cheapest = ₹; Fastest = minutes (drive + charge, charging slows above 80%); Eco = kg CO₂ from the electricity bought.</span></li>
            <li><span><b>Agentic assistant.</b> Reads your sentence, fills trip slots, asks for what is missing and calls the same planner, station and explain functions as the UI.</span></li>
          </ol>
        </div>
        <div className="card">
          <div className="head"><h3>Data and limitations</h3></div>
          <div className="kv" style={{ gridTemplateColumns: 'repeat(2, 1fr)', marginBottom: 12 }}>
            <div><span>Places</span><b>{NODES.length}</b></div><div><span>Road links</span><b>{EDGES.length}</b></div>
            <div><span>Stations</span><b>{STATIONS.length}</b></div><div><span>EV models</span><b>{VEHICLES.length}</b></div>
          </div>
          <ul className="expl">
            <li>Coverage: all 31 Karnataka districts, plus a South &amp; West India starter network (Tamil Nadu, Kerala, Goa, Maharashtra, Telangana, Andhra Pradesh). It is not all of India.</li>
            <li>Station prices, power and availability are <b>sample data</b>. No live charger API is connected.</li>
            <li>Road distances are estimates between place centres; consumption includes a hill-road factor on ghats.</li>
            <li>Saved trips are stored in your browser only.</li>
          </ul>
          <p className="hint" style={{ marginTop: 10 }}>Built with Next.js, React and TypeScript; deployable on Vercel.</p>
        </div>
      </div>
    </>
  );
}
