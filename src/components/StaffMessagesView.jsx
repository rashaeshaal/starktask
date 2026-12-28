import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where
} from 'firebase/firestore';
import { MessageSquare, Search, Send, Users } from 'lucide-react';
import { db } from '../firebase';

const TEAM_GROUPS = ['Sales', 'Operations', 'Warehouse', 'Transport', 'Accounts', 'Management'];

export default function StaffMessagesView({ currentUser, employees = [] }) {
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const myName = currentUser?.fullName || currentUser?.name || 'Staff';

  const [channelType, setChannelType] = useState('group'); // group | direct
  const [selectedGroup, setSelectedGroup] = useState('Sales');
  const [selectedPeer, setSelectedPeer] = useState(null);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');

  const channelId = useMemo(() => {
    if (channelType === 'group') return `group_${selectedGroup.toLowerCase()}`;
    if (!selectedPeer) return '';
    const peerUid = String(selectedPeer.uid || selectedPeer.id || selectedPeer.employeeId);
    return [uid, peerUid].sort().join('__');
  }, [channelType, selectedGroup, selectedPeer, uid]);

  useEffect(() => {
    if (!channelId) {
      setMessages([]);
      return undefined;
    }
    const q = query(
      collection(db, 'staffMessages'),
      where('channelId', '==', channelId),
      orderBy('createdAt', 'asc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {
      setMessages([]);
    });
    return () => unsub();
  }, [channelId]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      const eUid = String(e.uid || e.id || e.employeeId);
      if (eUid === uid) return false;
      const name = String(e.fullName || e.name || '').toLowerCase();
      return !q || name.includes(q);
    });
  }, [employees, search, uid]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !channelId) return;
    await addDoc(collection(db, 'staffMessages'), {
      channelId,
      senderUid: uid,
      senderName: myName,
      text: draft.trim(),
      readBy: [uid],
      createdAt: serverTimestamp()
    });
    setDraft('');
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr] h-[calc(100vh-140px)] text-[#142444]">
      {/* Left Sidebar: Groups & Staff */}
      <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col overflow-hidden">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Team Groups</div>
        <div className="space-y-1 mb-4">
          {TEAM_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setChannelType('group');
                setSelectedGroup(g);
              }}
              className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                channelType === 'group' && selectedGroup === g ? 'bg-[#1D63D8] text-white' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users size={14} /> {g}
            </button>
          ))}
        </div>

        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Direct Messages</div>
        <div className="relative mb-2">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff..."
            className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-2 text-xs"
          />
        </div>
        <div className="flex-1 overflow-y-auto space-y-1">
          {filteredStaff.map((emp) => {
            const eUid = String(emp.uid || emp.id || emp.employeeId);
            const active = channelType === 'direct' && String(selectedPeer?.uid || selectedPeer?.id || selectedPeer?.employeeId) === eUid;
            return (
              <button
                key={eUid}
                type="button"
                onClick={() => {
                  setChannelType('direct');
                  setSelectedPeer(emp);
                }}
                className={`w-full text-left rounded-lg px-3 py-2 text-xs font-medium cursor-pointer ${
                  active ? 'bg-[#1D63D8] text-white' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold truncate">{emp.fullName || emp.name}</div>
                <div className={`text-[10px] truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>{emp.role}</div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Chat Window */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs flex flex-col overflow-hidden">
        <header className="border-b border-slate-100 px-5 py-3.5 flex items-center gap-2">
          <MessageSquare size={16} className="text-[#1D63D8]" />
          <h2 className="text-sm font-bold text-slate-900">
            {channelType === 'group' ? `${selectedGroup} Team` : selectedPeer?.fullName || selectedPeer?.name || 'Select a staff member'}
          </h2>
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/40">
          {messages.map((m) => {
            const isMe = String(m.senderUid) === uid;
            return (
              <div key={m.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-xs ${isMe ? 'bg-[#1D63D8] text-white' : 'bg-white border border-slate-200 text-slate-800'}`}>
                  {!isMe && <div className="text-[10px] font-bold text-slate-500 mb-0.5">{m.senderName}</div>}
                  <div>{m.text}</div>
                </div>
              </div>
            );
          })}
          {messages.length === 0 && (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No messages yet. Start the conversation!
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="border-t border-slate-100 p-3 flex gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
          <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] cursor-pointer">
            <Send size={14} /> Send
          </button>
        </form>
      </section>
    </div>
  );
}
