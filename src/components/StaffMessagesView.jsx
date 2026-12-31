import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, getDocs, limit, onSnapshot,
  orderBy, query, serverTimestamp, setDoc, updateDoc, where
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  ArrowLeft, Camera, Check, CheckCheck, Copy, Edit2, FileText,
  Paperclip, Plus, Reply, RotateCcw, Search, Send, Smile, Trash2, Users, X
} from 'lucide-react';
import { db, storage } from '../firebase';
import { getTodayDateString } from '../dateUtils';

const ALL_GROUPS = [
  { id: 'Sales', label: 'Sales', keywords: ['sales'] },
  { id: 'Operations', label: 'Operations', keywords: ['operations', 'op'] },
  { id: 'Warehouse', label: 'Warehouse', keywords: ['warehouse', 'inventory', 'store'] },
  { id: 'Transport', label: 'Transport', keywords: ['transport', 'delivery', 'driver'] },
  { id: 'Accounts', label: 'Accounts', keywords: ['accounts', 'finance'] },
  { id: 'Management', label: 'Management', keywords: ['management', 'admin', 'hr', 'md', 'gm'] }
];

const REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉'];

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatTime(ts) {
  if (!ts) return '';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(d);
}

function formatDateLabel(ts) {
  if (!ts) return '';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const ymd = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const today = getTodayDateString();
  const yest = new Date(`${today}T12:00:00Z`);
  yest.setUTCDate(yest.getUTCDate() - 1);
  const yestStr = yest.toISOString().slice(0, 10);
  if (ymd === today) return 'Today';
  if (ymd === yestStr) return 'Yesterday';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
}

function isCompanyHead(user) {
  const r = String(user?.role || '').toLowerCase();
  return ['md', 'managing director', 'gm', 'general manager', 'genaral manager', 'director', 'cso', 'cfo', 'admin'].some(k => r.includes(k));
}

export default function StaffMessagesView({ currentUser, employees = [] }) {
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const myName = currentUser?.fullName || currentUser?.name || 'Team Member';
  const headUser = isCompanyHead(currentUser);

  const [allEmployees, setAllEmployees] = useState(employees);
  const [selectedChannel, setSelectedChannel] = useState(null); // { type: 'group'|'direct', id, name, subtitle, peer? }
  const [search, setSearch] = useState('');
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');

  const [allRecentMessages, setAllRecentMessages] = useState([]);
  const [channelMessages, setChannelMessages] = useState([]);
  const [msgLimit, setMsgLimit] = useState(50);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [failedQueue, setFailedQueue] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [showJumpBtn, setShowJumpBtn] = useState(false);

  const listRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  useEffect(() => {
    if (employees.length > 0) {
      setAllEmployees(employees);
      return;
    }
    getDocs(collection(db, 'employees'))
      .then(snap => setAllEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() }))))
      .catch(() => {});
  }, [employees]);

  const activeStaff = useMemo(() => {
    return allEmployees.filter(emp => {
      const eUid = String(emp.uid || emp.id || emp.employeeId || '');
      if (!eUid || eUid === uid) return false;
      const st = String(emp.employmentStatus || emp.status || 'active').toLowerCase();
      return st !== 'inactive' && st !== 'terminated';
    });
  }, [allEmployees, uid]);

  const myGroups = useMemo(() => {
    if (headUser) return ALL_GROUPS;
    const dept = String(currentUser?.department || currentUser?.departmentId || '').toLowerCase();
    const role = String(currentUser?.role || '').toLowerCase();
    const matched = ALL_GROUPS.filter(g => g.keywords.some(k => dept.includes(k) || role.includes(k)));
    return matched.length > 0 ? matched : [ALL_GROUPS[0]];
  }, [headUser, currentUser]);

  // Subscribe to recent messages across channels for previews, sorting, and unread counts
  useEffect(() => {
    const q = query(collection(db, 'staffMessages'), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(q, (snap) => {
      setAllRecentMessages(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
  }, []);

  // Build unified conversation list
  const conversations = useMemo(() => {
    const list = [];
    myGroups.forEach(g => {
      const channelId = `group_${g.id.toLowerCase()}`;
      const msgs = allRecentMessages.filter(m => m.channelId === channelId);
      const last = msgs[0] || null;
      const unread = msgs.filter(m => m.senderUid !== uid && !(Array.isArray(m.readBy) && m.readBy.includes(uid))).length;
      const memberCount = allEmployees.filter(e =>
        g.keywords.some(k => String(e.department || e.departmentId || '').toLowerCase().includes(k))
      ).length;
      list.push({
        type: 'group',
        id: channelId,
        name: `${g.label} Team`,
        subtitle: `${memberCount || 'Team'} members`,
        lastMsg: last,
        unread
      });
    });

    activeStaff.forEach(emp => {
      const eUid = String(emp.uid || emp.id || emp.employeeId);
      const channelId = `dm_${[uid, eUid].sort().join('_')}`;
      const msgs = allRecentMessages.filter(m => m.channelId === channelId);
      if (msgs.length === 0 && selectedChannel?.id !== channelId) return;
      const last = msgs[0] || null;
      const unread = msgs.filter(m => m.senderUid !== uid && !(Array.isArray(m.readBy) && m.readBy.includes(uid))).length;
      list.push({
        type: 'direct',
        id: channelId,
        name: emp.fullName || emp.name || 'Staff',
        subtitle: emp.role || emp.designation || 'Staff',
        peer: emp,
        lastMsg: last,
        unread
      });
    });

    const q = search.trim().toLowerCase();
    return list
      .filter(c => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const ta = a.lastMsg?.createdAt?.toMillis?.() || 0;
        const tb = b.lastMsg?.createdAt?.toMillis?.() || 0;
        return tb - ta;
      });
  }, [myGroups, activeStaff, allEmployees, allRecentMessages, uid, search, selectedChannel?.id]);

  // Auto-select first group on desktop if none selected
  useEffect(() => {
    if (!selectedChannel && conversations.length > 0 && window.innerWidth >= 1024) {
      setSelectedChannel(conversations[0]);
    }
  }, [conversations, selectedChannel]);

  // Subscribe to selected channel messages
  useEffect(() => {
    if (!selectedChannel?.id) return undefined;
    setLoadingMsgs(true);
    setLoadError('');
    const q = query(
      collection(db, 'staffMessages'),
      where('channelId', '==', selectedChannel.id),
      orderBy('createdAt', 'desc'),
      limit(msgLimit)
    );
    return onSnapshot(q, (snap) => {
      const docs = snap.docs.map(d => ({ id: d.id, ...d.data() })).reverse();
      setChannelMessages(docs);
      setLoadingMsgs(false);
      // Mark unread messages as read
      docs.forEach(m => {
        if (m.senderUid !== uid && !(Array.isArray(m.readBy) && m.readBy.includes(uid))) {
          updateDoc(doc(db, 'staffMessages', m.id), {
            readBy: [...(m.readBy || []), uid]
          }).catch(() => {});
        }
      });
    }, (err) => {
      setLoadError(err?.message || 'Could not load messages.');
      setLoadingMsgs(false);
    });
  }, [selectedChannel?.id, msgLimit, uid]);

  // Typing indicator listener
  useEffect(() => {
    if (!selectedChannel?.id) return undefined;
    const q = query(collection(db, 'staffTyping'), where('channelId', '==', selectedChannel.id));
    return onSnapshot(q, (snap) => {
      const now = Date.now();
      const active = snap.docs
        .map(d => d.data())
        .filter(d => d.uid !== uid && d.isTyping && (now - (d.updatedAtMs || 0) < 6000))
        .map(d => d.name);
      setTypingUsers(active);
    }, () => {});
  }, [selectedChannel?.id, uid]);

  const setTypingState = (isTyping) => {
    if (!selectedChannel?.id) return;
    setDoc(doc(db, 'staffTyping', `${selectedChannel.id}_${uid}`), {
      channelId: selectedChannel.id,
      uid,
      name: myName,
      isTyping,
      updatedAtMs: Date.now()
    }).catch(() => {});
  };

  const handleFileUpload = (file) => {
    if (!file || !selectedChannel?.id) return;
    const storageRef = ref(storage, `staffMessages/${selectedChannel.id}/${Date.now()}_${file.name}`);
    const task = uploadBytesResumable(storageRef, file);
    setUploadProgress(0);
    task.on(
      'state_changed',
      (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      () => setUploadProgress(null),
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        setPendingAttachment({ url, name: file.name, type: file.type });
        setUploadProgress(null);
      }
    );
  };

  const sendMessage = async (retryPayload = null) => {
    const text = retryPayload ? retryPayload.text : draft.trim();
    const attachment = retryPayload ? retryPayload.attachment : pendingAttachment;
    if ((!text && !attachment) || !selectedChannel?.id) return;

    if (editingMsg && !retryPayload) {
      await updateDoc(doc(db, 'staffMessages', editingMsg.id), {
        text,
        editedAt: serverTimestamp()
      });
      setEditingMsg(null);
      setDraft('');
      return;
    }

    const payload = {
      channelId: selectedChannel.id,
      senderUid: uid,
      senderName: myName,
      text,
      attachment: attachment || null,
      replyTo: replyTo ? { id: replyTo.id, senderName: replyTo.senderName, text: replyTo.text } : null,
      reactions: {},
      readBy: [uid],
      createdAt: serverTimestamp()
    };

    if (!retryPayload) {
      setDraft('');
      setPendingAttachment(null);
      setReplyTo(null);
      setTypingState(false);
    }

    try {
      await addDoc(collection(db, 'staffMessages'), payload);
      if (retryPayload) {
        setFailedQueue(prev => prev.filter(f => f.tempId !== retryPayload.tempId));
      }
      setTimeout(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
      }, 80);
    } catch {
      if (!retryPayload) {
        setFailedQueue(prev => [...prev, { ...payload, tempId: Date.now() }]);
      }
    }
  };

  const toggleReaction = async (msg, emoji) => {
    const current = msg.reactions?.[emoji] || [];
    const next = current.includes(uid) ? current.filter(id => id !== uid) : [...current, uid];
    await updateDoc(doc(db, 'staffMessages', msg.id), {
      [`reactions.${emoji}`]: next
    }).catch(() => {});
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    if (el.scrollTop < 40 && channelMessages.length >= msgLimit) {
      setMsgLimit(prev => prev + 30);
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    setShowJumpBtn(!nearBottom);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4 h-[calc(100vh-110px)] text-[#142444]">
      {/* Left Panel */}
      <aside className={`rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs flex flex-col overflow-hidden ${selectedChannel ? 'hidden lg:flex' : 'flex'}`}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-[#14283F]">Messages</h2>
          <button
            type="button"
            onClick={() => setShowNewChat(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#14283F] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D3854] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New chat
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs focus:border-[#1D63D8] focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-1">
          {conversations.map(c => {
            const active = selectedChannel?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedChannel(c)}
                className={`w-full flex items-center gap-3 rounded-xl p-2.5 text-left transition cursor-pointer ${
                  active ? 'bg-[#1D63D8] text-white' : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-[#14283F] text-white'
                }`}>
                  {c.type === 'group' ? <Users className="w-4 h-4" /> : getInitials(c.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold truncate">{c.name}</span>
                    {c.lastMsg?.createdAt && (
                      <span className={`text-[10px] shrink-0 ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                        {formatTime(c.lastMsg.createdAt)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 mt-0.5">
                    <span className={`text-[11px] truncate ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                      {c.lastMsg?.text || (c.lastMsg?.attachment ? 'Attachment' : c.subtitle)}
                    </span>
                    {c.unread > 0 && (
                      <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        active ? 'bg-white text-[#1D63D8]' : 'bg-[#1D63D8] text-white'
                      }`}>
                        {c.unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Chat Window */}
      <section className={`rounded-2xl border border-slate-200 bg-white shadow-2xs flex flex-col overflow-hidden ${selectedChannel ? 'flex' : 'hidden lg:flex'}`}>
        {!selectedChannel ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs">
            Select a conversation to start chatting.
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="shrink-0 px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedChannel(null)}
                  className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-9 h-9 rounded-full bg-[#14283F] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {selectedChannel.type === 'group' ? <Users className="w-4 h-4" /> : getInitials(selectedChannel.name)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#14283F] truncate">{selectedChannel.name}</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {typingUsers.length > 0 ? `${typingUsers.join(', ')} typing...` : selectedChannel.subtitle}
                  </p>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div ref={listRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] relative">
              {loadingMsgs && <p className="text-center text-xs text-slate-400 py-4">Loading messages...</p>}
              {loadError && <p className="text-center text-xs text-rose-600 py-4">{loadError}</p>}
              {!loadingMsgs && channelMessages.length === 0 && (
                <p className="text-center text-xs text-slate-400 py-8">No messages yet. Start the conversation!</p>
              )}

              {channelMessages.map((m, idx) => {
                const isMe = m.senderUid === uid;
                const dateLabel = formatDateLabel(m.createdAt);
                const prevLabel = idx > 0 ? formatDateLabel(channelMessages[idx - 1].createdAt) : '';
                const showDate = dateLabel && dateLabel !== prevLabel;
                const isRead = Array.isArray(m.readBy) && m.readBy.length > 1;
                return (
                  <React.Fragment key={m.id}>
                    {showDate && (
                      <div className="flex justify-center my-2">
                        <span className="rounded-full bg-white border border-slate-200 px-3 py-0.5 text-[10px] font-semibold text-slate-500">
                          {dateLabel}
                        </span>
                      </div>
                    )}
                    <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className={`group max-w-[78%] rounded-2xl px-3.5 py-2 text-xs shadow-2xs ${
                        isMe ? 'bg-[#14283F] text-white' : 'bg-white border border-slate-200 text-slate-800'
                      }`}>
                        {!isMe && selectedChannel.type === 'group' && (
                          <p className="text-[10px] font-bold text-[#1D63D8] mb-0.5">{m.senderName}</p>
                        )}
                        {m.replyTo && (
                          <div className={`mb-1.5 rounded-lg px-2 py-1 text-[10px] border-l-2 ${
                            isMe ? 'bg-white/10 border-blue-300 text-blue-100' : 'bg-slate-50 border-blue-500 text-slate-500'
                          }`}>
                            <span className="font-semibold">{m.replyTo.senderName}: </span>{m.replyTo.text}
                          </div>
                        )}
                        {m.attachment && (
                          <a href={m.attachment.url} target="_blank" rel="noreferrer" className="block mb-1.5">
                            {m.attachment.type?.startsWith('image/') ? (
                              <img src={m.attachment.url} alt={m.attachment.name} className="max-h-48 rounded-lg object-cover" />
                            ) : (
                              <span className="inline-flex items-center gap-1.5 underline">
                                <FileText className="w-3.5 h-3.5" /> {m.attachment.name}
                              </span>
                            )}
                          </a>
                        )}
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}

                        <div className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${isMe ? 'text-blue-100' : 'text-slate-400'}`}>
                          {m.editedAt && <span>(edited)</span>}
                          <span>{formatTime(m.createdAt)}</span>
                          {isMe && (isRead ? <CheckCheck className="w-3 h-3 text-emerald-400" /> : <Check className="w-3 h-3" />)}
                        </div>
                      </div>

                      {/* Reactions & Quick Actions */}
                      <div className="flex items-center gap-1 mt-1 px-1">
                        {Object.entries(m.reactions || {}).map(([emoji, users]) =>
                          Array.isArray(users) && users.length > 0 ? (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => toggleReaction(m, emoji)}
                              className="rounded-full bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] cursor-pointer"
                            >
                              {emoji} {users.length}
                            </button>
                          ) : null
                        )}
                        <div className="opacity-0 group-hover:opacity-100 hover:opacity-100 flex items-center gap-1 text-slate-400">
                          {REACTION_EMOJIS.map(e => (
                            <button key={e} type="button" onClick={() => toggleReaction(m, e)} className="text-[11px] hover:scale-110 cursor-pointer">{e}</button>
                          ))}
                          <button type="button" onClick={() => setReplyTo(m)} title="Reply" className="p-0.5 hover:text-slate-700 cursor-pointer"><Reply className="w-3 h-3" /></button>
                          <button type="button" onClick={() => navigator.clipboard?.writeText(m.text || '')} title="Copy" className="p-0.5 hover:text-slate-700 cursor-pointer"><Copy className="w-3 h-3" /></button>
                          {isMe && (
                            <>
                              <button type="button" onClick={() => { setEditingMsg(m); setDraft(m.text || ''); }} title="Edit" className="p-0.5 hover:text-slate-700 cursor-pointer"><Edit2 className="w-3 h-3" /></button>
                              <button type="button" onClick={() => deleteDoc(doc(db, 'staffMessages', m.id))} title="Delete" className="p-0.5 hover:text-rose-600 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </React.Fragment>
                );
              })}

              {failedQueue.map(f => (
                <div key={f.tempId} className="flex justify-end">
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
                    <span>{f.text}</span>
                    <button type="button" onClick={() => sendMessage(f)} className="inline-flex items-center gap-1 font-bold underline cursor-pointer">
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                </div>
              ))}

              {showJumpBtn && (
                <button
                  type="button"
                  onClick={() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })}
                  className="sticky bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#1D63D8] px-3 py-1 text-[11px] font-semibold text-white shadow-md cursor-pointer"
                >
                  New messages ↓
                </button>
              )}
            </div>

            {/* Composer */}
            <div className="shrink-0 p-3 border-t border-slate-100 bg-white space-y-2 relative">
              {mentionQuery !== null && selectedChannel.type === 'group' && (
                <div className="absolute bottom-full left-3 mb-1 w-56 max-h-40 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg p-1 text-xs">
                  {activeStaff
                    .filter(e => (e.fullName || e.name || '').toLowerCase().includes(mentionQuery.toLowerCase()))
                    .slice(0, 6)
                    .map(e => {
                      const n = e.fullName || e.name;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => {
                            setDraft(prev => prev.replace(/@\w*$/, `@${n} `));
                            setMentionQuery(null);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-medium cursor-pointer"
                        >
                          {n}
                        </button>
                      );
                    })}
                </div>
              )}

              {(replyTo || editingMsg) && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
                  <span>{editingMsg ? 'Editing message' : `Replying to ${replyTo.senderName}`}</span>
                  <button type="button" onClick={() => { setReplyTo(null); setEditingMsg(null); }} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
              )}

              {uploadProgress !== null && (
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-[#1D63D8]" style={{ width: `${uploadProgress}%` }} />
                </div>
              )}

              {pendingAttachment && (
                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-1.5 text-xs text-blue-800">
                  <span className="truncate">{pendingAttachment.name}</span>
                  <button type="button" onClick={() => setPendingAttachment(null)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
              )}

              <div className="flex items-end gap-2">
                <input ref={fileInputRef} type="file" className="hidden" onChange={e => handleFileUpload(e.target.files?.[0])} />
                <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => handleFileUpload(e.target.files?.[0])} />
                <button type="button" onClick={() => fileInputRef.current?.click()} title="Attach file" className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer">
                  <Paperclip className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => cameraInputRef.current?.click()} title="Camera" className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer">
                  <Camera className="w-4 h-4" />
                </button>
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft(val);
                    setTypingState(val.trim().length > 0);
                    const m = val.match(/@(\w*)$/);
                    setMentionQuery(m ? m[1] : null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder="Type a message... (Enter to send, Shift+Enter for new line)"
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-[#1D63D8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => sendMessage()}
                  className="rounded-xl bg-[#1D63D8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1552B8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* New Chat Modal */}
      {showNewChat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#14283F]">New Direct Chat</h3>
              <button type="button" onClick={() => setShowNewChat(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input
              type="text"
              value={newChatSearch}
              onChange={(e) => setNewChatSearch(e.target.value)}
              placeholder="Search active staff..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {activeStaff
                .filter(e => (e.fullName || e.name || '').toLowerCase().includes(newChatSearch.toLowerCase()))
                .map(emp => {
                  const eUid = String(emp.uid || emp.id || emp.employeeId);
                  const channelId = `dm_${[uid, eUid].sort().join('_')}`;
                  return (
                    <button
                      key={eUid}
                      type="button"
                      onClick={() => {
                        setSelectedChannel({
                          type: 'direct',
                          id: channelId,
                          name: emp.fullName || emp.name,
                          subtitle: emp.role || 'Staff',
                          peer: emp
                        });
                        setShowNewChat(false);
                      }}
                      className="w-full py-2.5 px-2 text-left hover:bg-slate-50 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900">{emp.fullName || emp.name}</span>
                      <span className="text-slate-400">{emp.role || 'Staff'}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
