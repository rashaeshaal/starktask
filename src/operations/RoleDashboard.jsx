import React, { useState } from 'react';
import { ArrowRight, Bell } from 'lucide-react';
import CSODashboard from './CSODashboard';

const configs = {
  managing: {
    title: 'Managing Director', subtitle: 'Business Performance | All Departments',
    metrics: [['Revenue (Today)','₹1.22 Cr','+12% vs Yesterday'],['Sales','160 Doors','+12% vs Yesterday'],['Dispatch','145 Doors','+8% vs Yesterday'],['Reports In','38 / 46','83% submitted'],['Decisions Required','3','View Details'],['Pending / Attention','12','View Details']],
    progress: ['32%','₹4.00 / 12.50 Cr','Revenue Target: ₹12.5 Cr','Balance: ₹8.5 Cr','Daily Run: ₹30 L'],
    departments: [['Operations (DOO)','Overall report','Submitted','1%'],['Sales','11 / 16','Reports in','69%'],['Finance','₹1.22 Cr','Collection Today','1%'],['Warehouse & Purchase','9 / 11','Reports in','82%'],['HR & Service','7 / 9','Reports in','78%'],['Admin, IT & SOP','4 / 6','Reports in','67%']],
    activities: [['DOO Overall Report Submitted','Director Operations · 05:10 PM'],['3 Decisions Waiting','Director Operations · 04:00 PM'],['Collection Received – ₹18 L','Finance · 10:24 AM'],['HR Officer Report Late','HR · 03:45 PM']],
    kpis: [['Revenue (₹ Cr)','4.00 / 12.50',32],['Sales (Doors)','1,600 / 5,000',32],['Collections (₹ Cr)','4.20 / 10.00',42],['QC Pass Rate','98% / 95%',103],['Reports On Time','38 / 46',83]]
  },
  regional: {
    title: 'Warehouse, Transport & Purchase', subtitle: 'Regional Operations | Stock | Dispatch | Delivery | Purchase',
    metrics: [['Closing Stock','3,820 Doors','Healthy'],['Inward','85 Doors','+12 vs Yesterday'],['Outward','145 Doors','+8% vs Yesterday'],['Pending Dispatch','18 Orders','View Details'],['Deliveries','138 / 150','92% on time'],['Damaged Stock','3 Units','Logged 03:10 PM']],
    progress: ['29%','1,450 / 5,000 Doors','Dispatch Target: 5,000','Balance: 3,550 Doors','Daily Run Rate: 175 Doors'],
    departments: [['Warehouse','3,820 Doors','Healthy','1%'],['Loading','12 Loads','Pending: 3','80%'],['Transport','12 Vehicles','9 on route','75%'],['Delivery Partners','138 Delivered','Target: 150','92%'],['Purchase','4 Orders','Pending: 6','67%'],['Low Stock','3 Items','Needs purchase','50%']],
    activities: [['Loads Completed – 12','Loading Staff · 08:30 AM'],['Low Stock Flagged – 3 Items','Inventory Manager · 11:00 AM'],['Delivery Proof Uploaded – 20','Delivery Partners · 01:30 PM'],['Purchase Orders Raised – 4','Purchase Officer · 03:00 PM']],
    kpis: [['Dispatch','1,450 / 5,000',29],['Deliveries','138 / 150',92],['Stock Accuracy','99% / 98%',101],['Purchase Closed','8 / 12',67],['Damaged Stock','3 / 5 limit',60]]
  },
  sales: {
    title: 'Chief Sales Officer', subtitle: 'Sales | Marketing | Expansion',
    metrics: [['Total Sales','160 Doors','+12% vs Yesterday'],['Target Achievement','32%','Behind run rate'],['Dealer Orders','42','+6 vs Yesterday'],['New Dealers','3','+1 this week'],['Collections','?58 L','Today'],['Pending Orders','24','View Details']],
    progress: ['32%','1,600 / 5,000 Doors','Target: 5,000 Doors','Balance: 3,400 Doors','Daily Run Rate: 192 Doors'],
    departments: [['Sales Dept','160 Doors','8 of 11 reports in','72%'],['Marketing','86 Leads','Conversion 18%','1%'],['Expansion','2 Site Visits','3 Pending Openings','60%'],['Dealer Activation','75 Active','+20% vs Last Month','1%'],['Outstanding','?3.4 Cr','Dealer Outstanding','45%'],['Team Performance','11 / 16','Reports submitted','69%']],
    activities: [['New Dealer Order – 20 Doors','Kozhikode Dealer · 10:24 AM'],['Campaign Leads Posted','Marketing Head · 01:00 PM'],['Site Visit Completed','Expansion Executive · 03:30 PM'],['Collection Received – ?18 L','Regional Manager · 04:10 PM']],
    kpis: [['Sales (Doors)','1,600 / 5,000',32],['New Dealers','9 / 20',45],['Collections (? Cr)','4.20 / 10.00',42],['Lead Conversion','18% / 15%',120],['Showroom Openings','3 / 6',50]]
  },
  finance: {
    title: 'Chief Finance Officer', subtitle: 'Accounts | Collections | Payments | Profit',
    metrics: [['Total Sales','?4.00 Cr','+12% vs Yesterday'],['Total Collection','?1.22 Cr','Today'],['Total Outstanding','?3.4 Cr','Dealer Outstanding'],['Bank Balance','?2.8 Cr','Reconciliation open'],['Cash Balance','?6.5 L','Today'],['Total Expenses','?42 L','Month to date']],
    progress: ['42%','?4.20 / 10.00 Cr','Collection Target: ?10 Cr','Balance: ?5.80 Cr','Daily Run: ?30 L'],
    departments: [['Collections','?1.22 Cr','Today','1%'],['Receivables','?3.4 Cr','Aging 30+ days','60%'],['Payables','?1.9 Cr','Due this week','70%'],['Supplier Payments','?36 L','Paid today','1%'],['Profit Status','Healthy','Margin 14%','1%'],['Bank Reconciliation','1 Open','Accounts Manager','1%']],
    activities: [['Collection Received – ?18 L','Kozhikode Dealer · 10:24 AM'],['Supplier Payment – ?36 L','Accounts Team · 12:15 PM'],['Cash Entries Posted','Accountants · 02:00 PM'],['Bank Reconciliation Pending','Accounts Manager · 04:00 PM']],
    kpis: [['Revenue (? Cr)','4.00 / 12.50',32],['Collections (? Cr)','4.20 / 10.00',42],['Expenses (? Cr)','0.42 / 0.60',70],['Outstanding Cut','3.4 / 4.0',85],['Profit Margin','14% / 12%',117]]
  },
  operations: {
    title: 'Operations Head', subtitle: 'Warehouse | Transport | Purchase | Service | HR',
    metrics: [['Warehouse Stock','3,820 Doors','Healthy'],['Dispatch','145 Doors','+8% vs Yesterday'],['Transport','12 Vehicles','9 on route'],['Purchase Orders','4','Raised today'],['Service Complaints','18','Open: 4'],['Pending Issues','12','View Details']],
    progress: ['29%','1,450 / 5,000 Doors','Dispatch Target: 5,000','Balance: 3,550 Doors','Daily Run Rate: 175 Doors'],
    departments: [['Warehouse','3,820 Doors','Low stock: 3 items','1%'],['Transport','145 Doors','Target: 150','97%'],['Purchase','4 Orders','Pending: 6','67%'],['Service','18 Tickets','Open: 4','1%'],['HR','46 Present','Leave: 3','1%'],['Regional Performance','4 Regions','1 behind','75%']],
    activities: [['Loads Completed – 12','Loading Staff · 08:30 AM'],['Low Stock Flagged','Inventory Manager · 11:00 AM'],['Delivery Proof Uploaded','Delivery Partner · 01:30 PM'],['Purchase Orders Raised – 4','Purchase Officer · 03:00 PM']],
    kpis: [['Dispatch','1,450 / 5,000',29],['Deliveries','138 / 150',92],['Stock Accuracy','99% / 98%',101],['Complaints Resolved','14 / 18',78]]
  },
  hr: {
    title: 'HR & Service Head', subtitle: 'Attendance | Leave | Recruitment | Complaints | Technicians',
    metrics: [['Staff Present','46 / 50','92% attendance'],['Leave Requests','3','Pending Approvals'],['New Recruitment','2','Open positions'],['Complaints','18','Open: 4'],['Resolved Today','14','+3 vs Yesterday'],['Pending Cases','12','View Details']],
    progress: ['78%','14 / 18 Complaints','Resolved Today','Balance: 4 Cases','Avg Resolution: 5.2 hrs'],
    departments: [['Attendance','46 Present','Absent: 4','1%'],['Leave','3 Requests','Pending Approvals','50%'],['Recruitment','2 Open','Interviews: 3','1%'],['Service Visits','22 Visits','Technicians: 9','1%'],['Customer Feedback','4.3 / 5','This month','1%'],['Spare Requirements','5 Items','Shortage','40%']],
    activities: [['Attendance Entered','HR Executive · 08:50 AM'],['Leave Entries Closed','HR Manager · 10:00 AM'],['6 Complaints Assigned','Service Coordinator · 11:40 AM'],['Spare Shortage Reported','Technicians · 02:00 PM']],
    kpis: [['Attendance','92% / 95%',97],['Complaints Resolved','14 / 18',78],['Customer Feedback','4.3 / 4.0',108],['Recruitment Filled','3 / 5',60]]
  },
  admin: {
    title: 'Admin, IT & SOP Head', subtitle: 'Administration | IT Systems | SOP Compliance',
    metrics: [['System Uptime','99.8%','Target = 99%'],['ERP Status','Online','No incidents'],['Open IT Tickets','9','-2 vs Yesterday'],['Backups','All OK','Last: 10:15 AM'],['SOP Compliance','94%','Target = 95%'],['Pending Corrections','1','View Details']],
    progress: ['67%','4 / 6 Reports','Submitted Today','Balance: 2 Reports','Open: 9 Tickets'],
    departments: [['Administration','5 Tasks','Pending Approvals: 2','70%'],['Housekeeping','Checklist','Completed','1%'],['IT Systems','9 Tickets','In progress','60%'],['Server & Network','Healthy','Backup OK','1%'],['SOP Audits','3 Done','Violations: 1','75%'],['User Access','4 Requests','Pending','50%']],
    activities: [['Housekeeping Checklist Done','Housekeeping · 08:40 AM'],['Backup Finished on All Servers','System Admin · 10:15 AM'],['Documents Updated','Admin Executive · 12:00 PM'],['SOP Correction Pending','SOP Executive · 04:00 PM']],
    kpis: [['IT Tickets Closed','14 / 23',61],['System Uptime','99.8% / 99%',101],['SOP Compliance','94% / 95%',99],['Audits Done','3 / 4',75],['Office Expenses','0.4 / 0.5',80]]
  }
};

export function getRoleDashboard(role = '') {
  const r = role.toLowerCase().replace(/\s+/g, ' ').trim();
  if (['md', 'managing director'].includes(r)) return configs.managing;
  if (['regional ops manager', 'regional operations manager'].includes(r)) return configs.regional;
  if (['cso', 'chief sales officer'].includes(r)) return configs.sales;
  if (['cfo', 'chief finance officer', 'chief financial officer'].includes(r)) return configs.finance;
  if (r === 'operations head') return configs.operations;
  if (['hr & service head', 'hr and service head'].includes(r)) return configs.hr;
  if (['admin, it & sop head', 'admin it & sop head', 'admin, it and sop head'].includes(r)) return configs.admin;
  return null;
}

export default function RoleDashboard({ config, currentUser, tasks = [], bookings = [], onNavigate }) {
  const [tab, setTab] = useState('Today');
  const colors = ['blue','green','purple','amber','blue','red'];
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const ids = [currentUser?.id, currentUser?.uid, currentUser?.employeeId].filter(Boolean).map(String);
  const myTasks = tasks.filter(t => [t.assignedToId,t.assignedTo,t.assigneeId,...(t.assigneeIds || [])].some(id => id && ids.includes(String(id))) && !['done','completed','approved'].includes(String(t.status || '').toLowerCase())).filter(t => {
    const due = String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0,10);
    if (tab === 'Today') return due === today;
    if (tab === 'Overdue') return due && due < today;
    const end = new Date(`${today}T12:00:00`); end.setDate(end.getDate() + 6); return due >= today && due <= end.toLocaleDateString('en-CA');
  });
  const dateQuantity = b => Number(b.totalQuantity) || (b.lines || []).reduce((sum,l) => sum + (Number(l.quantity) || 0),0);
  const dateBookings = bookings.filter(b => String(b.bookingDate || b.bookedAt || '').slice(0,10) === today && !['cancelled','canceled'].includes(String(b.status || '').toLowerCase()));
  const doorsToday = dateBookings.reduce((sum,b) => sum + dateQuantity(b),0);
  const statusValue = label => {
    if (config.title === 'Chief Sales Officer' && label === 'Total Sales') return `${doorsToday} doors booked`;
    if (config.title === 'Chief Sales Officer' && label === 'Dealer Orders') return String(dateBookings.length);
    return '?';
  };
  if (config.title === 'Chief Sales Officer') return <CSODashboard currentUser={currentUser} onNavigate={onNavigate} />;
  return <div className="ops-dashboard space-y-4 text-[#142444]">
    <header className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold">{config.title}</h1><p className="text-xs text-slate-500">{config.subtitle}</p></div><span className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs">{today}</span></header>
    {myTasks.length > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 shadow-2xs">
        <div className="flex items-center gap-2.5 font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white"><Bell size={16} /></span>
          <span>You have {myTasks.length} pending task{myTasks.length > 1 ? 's' : ''} in My Schedule</span>
        </div>
        <button type="button" onClick={() => onNavigate('my_tasks')} className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 cursor-pointer">Open My Schedule</button>
      </div>
    )}
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]"><section className="ops-panel"><div className="flex justify-between"><h3 className="ops-title">My Schedule · {config.title}</h3><button className="ops-link" onClick={() => onNavigate('my_tasks')}>View Tasks <ArrowRight size={15}/></button></div><div className="mt-3 flex gap-5 border-b border-slate-200">{['Today','This Week','Overdue'].map(t => <button key={t} onClick={() => setTab(t)} className={`pb-2 text-xs font-semibold ${tab === t ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500'}`}>{t}</button>)}</div>{myTasks.length ? myTasks.slice(0,5).map((t,i) => <div key={t.id || i} className="flex gap-3 border-b border-slate-100 py-3 text-xs"><span className="flex-1 font-medium">{t.title || 'Untitled task'}</span><span className="text-slate-500">{String(t.deadlineDate || t.dueDate || t.taskDate || '').slice(0,10)}</span></div>) : <p className="py-8 text-center text-xs text-slate-500">No {tab.toLowerCase()} tasks assigned to you.</p>}</section><section className="ops-panel"><h3 className="ops-title">Monthly KPI Summary</h3>{config.kpis.map(([label]) => <div key={label} className="flex justify-between border-b border-slate-100 py-3 text-xs"><strong>{label}</strong><span className="text-slate-500">Not connected</span></div>)}</section></div>
    <h2 className="text-xl font-bold">Overview · Today</h2>
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-6">{config.metrics.map(([label],i) => <div key={label} className={`ops-metric ops-${colors[i]} !block`}><div className="text-xs text-slate-700">{label}</div><div className="mt-1 text-2xl font-bold text-[#142444]">{statusValue(label)}</div><div className="mt-1 text-[11px] text-slate-600">{statusValue(label) === '?' ? 'Data not connected' : 'Dealer bookings today'}</div></div>)}</section>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,2.35fr)_minmax(290px,1fr)]"><div className="space-y-4"><section className="ops-panel min-h-36"><h3 className="ops-title">Monthly Progress</h3><p className="mt-4 text-xs text-slate-500">Monthly targets and performance data are not connected.</p></section><section className="ops-panel"><h3 className="ops-title mb-3">Department Performance · Today</h3><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{config.departments.map(([label],i) => <div key={label} className="ops-department"><span className={`ops-icon ops-${colors[i]}`}/><div><span className="block text-xs font-semibold">{label}</span><strong className="block text-base">?</strong><span className="block text-[11px] text-slate-500">Data not connected</span></div></div>)}</div></section></div><section className="ops-panel"><h3 className="ops-title">Today's Key Activities</h3><p className="mt-4 text-xs text-slate-500">Department activity feed not connected.</p></section></div>
  </div>;
}
