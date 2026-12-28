import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  CheckSquare,
  Copy,
  Download,
  Image as ImageIcon,
  Search,
  Share2,
  Star
} from 'lucide-react';
import { db } from '../firebase';
import { subscribeToDoorCatalog } from '../firestoreService';

const FALLBACK_MEDIA = [
  {
    id: 'm_royal',
    name: 'Stark Royal Steel',
    category: 'Main Door',
    sizes: ['84x36', '84x42', '96x42'],
    colour: 'Teak Wood Finish',
    handles: ['Bar Handle', 'Smart Lock'],
    stock: 24,
    photoUrl: ''
  },
  {
    id: 'm_classic',
    name: 'Stark Classic Shield',
    category: 'Bedroom Door',
    sizes: ['81x32', '84x36'],
    colour: 'Walnut Brown',
    handles: ['Bar Handle', 'Smart Lock'],
    stock: 15,
    photoUrl: ''
  }
];

export default function SalesCoordinatorMediaLibraryView({ currentUser }) {
  const uid = String(currentUser?.uid || currentUser?.id || currentUser?.employeeId || 'unknown');
  const favKey = `sc_fav_doors_${uid}`;

  const [catalog, setCatalog] = useState([]);
  const [search, setSearch] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [copiedId, setCopiedId] = useState('');
  const [favs, setFavs] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(favKey) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsub = subscribeToDoorCatalog((items) => {
      if (items && items.length > 0) setCatalog(items);
    });
    return () => unsub?.();
  }, []);

  const items = useMemo(() => (catalog.length > 0 ? catalog : FALLBACK_MEDIA), [catalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyFavs && !favs.includes(item.id)) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.category,
        item.colour,
        ...(item.sizes || []),
        ...(item.handles || [])
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, search, onlyFavs, favs]);

  const toggleFav = (id) => {
    const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
    setFavs(next);
    localStorage.setItem(favKey, JSON.stringify(next));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const formatDetails = (item) =>
    `*${item.name}* (${item.category || 'Door'})\nSizes: ${(item.sizes || []).join(', ')}\nHandles: ${(item.handles || []).join(', ')}\nStock: ${Number(item.stock ?? 0) > 0 ? `${item.stock} available` : 'Out of stock'}`;

  const handleCopy = async (item) => {
    await navigator.clipboard?.writeText(formatDetails(item));
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const handleShareSelected = async (targetItems) => {
    const list = targetItems.length > 0 ? targetItems : items.filter((i) => selectedIds.includes(i.id));
    if (list.length === 0) return;
    const text = list.map(formatDetails).join('\n\n');

    await addDoc(collection(db, 'salesCoordinatorMediaShares'), {
      uid,
      itemIds: list.map((i) => i.id),
      itemNames: list.map((i) => i.name),
      sharedAt: serverTimestamp()
    });

    if (navigator.share) {
      try {
        await navigator.share({ title: 'Stark Steel Doors', text });
        return;
      } catch {
        // fallback to WhatsApp link
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
  };

  return (
    <div className="space-y-4 text-[#142444]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Door Photos & Media Library</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Search by model, category, size, colour, or handle and share directly to WhatsApp.
          </p>
        </div>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => handleShareSelected([])}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Share2 size={14} /> Share {selectedIds.length} Selected to WhatsApp
          </button>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search model, category, size, colour, handle..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => setOnlyFavs((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
            onlyFavs ? 'bg-amber-500 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Star size={14} /> Favourites
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((item) => {
          const isFav = favs.includes(item.id);
          const isSel = selectedIds.includes(item.id);
          const inStock = Number(item.stock ?? 0) > 0;

          return (
            <div key={item.id} className={`rounded-2xl border bg-white p-4 shadow-2xs space-y-3 ${isSel ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleSelect(item.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 cursor-pointer"
                >
                  <CheckSquare size={15} className={isSel ? 'text-blue-600' : 'text-slate-300'} />
                  <span>{item.name}</span>
                </button>
                <button type="button" onClick={() => toggleFav(item.id)} className="cursor-pointer">
                  <Star size={16} className={isFav ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />
                </button>
              </div>

              <div className="flex h-32 items-center justify-center rounded-xl bg-slate-100 text-slate-400 overflow-hidden">
                {item.photoUrl ? (
                  <img src={item.photoUrl} alt={item.name} className="h-full w-full object-cover" />
                ) : (
                  <ImageIcon size={28} />
                )}
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">{item.category || 'Door'} · {item.colour || 'Standard'}</span>
                <span className={`rounded-full px-2 py-0.5 font-semibold ${inStock ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {inStock ? `${item.stock} in stock` : 'Out of stock'}
                </span>
              </div>

              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleShareSelected([item])}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Share2 size={12} /> WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Copy size={12} /> {copiedId === item.id ? 'Copied' : 'Copy'}
                </button>
                {item.photoUrl && (
                  <a
                    href={item.photoUrl}
                    download
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download size={12} />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
