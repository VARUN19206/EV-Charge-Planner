'use client';
import { useState } from 'react';

interface Member { name: string; usn: string; role: string; color: string }
const COLORS = ['#8b7cf6', '#16a34a', '#f97316', '#f5b400', '#06b6d4', '#ec4899'];
const INITIAL: Member[] = [
  { name: 'Tharun L', usn: '4PM24CS168', role: 'Group Admin', color: COLORS[0] },
  { name: 'Varun H', usn: '4PM24CS175', role: 'Member', color: COLORS[1] },
  { name: 'Venkatesh Doranalli', usn: '4PM24CS177', role: 'Member', color: COLORS[2] },
  { name: 'Sultanuddin Badsha Peerzade', usn: '4PM25CS415', role: 'Member', color: COLORS[3] },
];

export default function Group() {
  const [members, setMembers] = useState(INITIAL);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [usn, setUsn] = useState('');

  const add = () => {
    if (!name.trim() || !usn.trim()) return;
    setMembers([...members, { name: name.trim(), usn: usn.trim().toUpperCase(), role: 'Member', color: COLORS[members.length % COLORS.length] }]);
    setName(''); setUsn(''); setOpen(false);
  };

  return (
    <>
      <h1 className="page-title">Group Members</h1>
      <p className="page-sub">Assessment · Group 12</p>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="head"><h3>Assessment topic</h3><span className="pill purple">Group ID 12</span></div>
        <p style={{ lineHeight: 1.6 }}>Cheapest path — <b>Cheapest-path planner for EV charging stops with charging cost using UCS</b>, built as an agentic AI application.</p>
      </div>
      <div className="card">
        <div className="head"><h3>Members</h3><button className="btn small" onClick={() => setOpen(!open)}>{open ? 'Cancel' : '+ Add Member'}</button></div>
        {open && (
          <div className="row" style={{ marginBottom: 14 }}>
            <div className="field"><label>Name</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="field"><label>USN</label><input className="input" value={usn} onChange={(e) => setUsn(e.target.value)} /></div>
            <button className="btn" onClick={add}>Add</button>
          </div>
        )}
        {members.map((m) => (
          <div className="member" key={m.usn}>
            <span className="av" style={{ background: m.color }}>{m.name[0]}</span>
            <div className="who"><b>{m.name}</b><span>{m.usn}</span></div>
            <span className={`pill ${m.role === 'Group Admin' ? 'blue' : 'green'}`}>{m.role}</span>
          </div>
        ))}
        <p className="hint" style={{ marginTop: 10 }}>Added members are kept only in this browser session (demo).</p>
      </div>
    </>
  );
}
