import React, { useState, useMemo, useEffect } from 'react';
import { Layers, Tag, Store, Plus, Search, X, Trash2, Edit2, Check } from 'lucide-react';
import { subscribeToDoorCatalog, saveDoorModel, deleteDoorModel } from './firestoreService';
import { STARK_DOOR_CATALOG } from './doorCatalog';
import { STARK_DEALER_DIRECTORY } from './dealerDirectory';

export default function CatalogAndDealersView({ currentUser, dealers = [] }) {
  const [activeTab, setActiveTab] = useState('doors');
  const [doorCatalog, setDoorCatalog] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Add Door Modal state
  const [showAddDoorModal, setShowAddDoorModal] = useState(false);
  const [newModelCode, setNewModelCode] = useState('');
  const [newModelCategory, setNewModelCategory] = useState('Standard Series');
  const [newModelSize, setNewModelSize] = useState('2050X880X70X5" SL');
  const [savingDoor, setSavingDoor] = useState(false);

  // Dynamic Categories state (no dummy data)
  const [customCategories, setCustomCategories] = useState(() => {
    try {
      const saved = localStorage.getItem('stark_door_categories');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState('');

  useEffect(() => {
    const unsub = subscribeToDoorCatalog((data) => {
      setDoorCatalog(data);
    });
    return () => unsub && unsub();
  }, []);

  const catalogList = doorCatalog.length > 0 ? doorCatalog : STARK_DOOR_CATALOG;
  const dealerList = dealers.length > 0 ? dealers : STARK_DEALER_DIRECTORY;

  const allCategories = useMemo(() => {
    const fromCatalog = catalogList.map(d => d.category || 'Standard Series');
    return Array.from(new Set([...customCategories, ...fromCatalog]));
  }, [catalogList, customCategories]);

  const filteredDoors = useMemo(() => {
    return catalogList.filter(d => {
      if (selectedCategory !== 'all' && (d.category || 'Standard Series') !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (d.model || '').toLowerCase().includes(q) || (d.category || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [catalogList, selectedCategory, searchQuery]);

  const filteredDealers = useMemo(() => {
    if (!searchQuery.trim()) return dealerList;
    const q = searchQuery.toLowerCase();
    return dealerList.filter(d =>
      (d.name || '').toLowerCase().includes(q) ||
      (d.region || d.state || '').toLowerCase().includes(q) ||
      (d.dealerCode || d.id || '').toLowerCase().includes(q)
    );
  }, [dealerList, searchQuery]);

  const handleAddDoor = async (e) => {
    e.preventDefault();
    if (!newModelCode.trim()) return;
    setSavingDoor(true);
    try {
      await saveDoorModel({
        model: newModelCode.trim().toUpperCase(),
        category: newModelCategory,
        status: 'Active',
        variants: [{ size: newModelSize.trim() || '2050X880X70X5" SL', status: 'ACTIVE' }]
      }, currentUser);
      setNewModelCode('');
      setShowAddDoorModal(false);
    } finally {
      setSavingDoor(false);
    }
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed || allCategories.includes(trimmed)) return;
    const updated = [...customCategories, trimmed];
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
    setNewCategoryName('');
  };

  const handleSaveEditCategory = (oldCat) => {
    const trimmed = editingCategoryValue.trim();
    if (!trimmed) return;
    const updated = customCategories.includes(oldCat)
      ? customCategories.map(c => (c === oldCat ? trimmed : c))
      : [...customCategories, trimmed];
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
    setEditingCategory(null);
    setEditingCategoryValue('');
  };

  const handleDeleteCategory = (cat) => {
    const updated = customCategories.filter(c => c !== cat);
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Doors, Categories & Dealers</h1>
          <p className="text-xs text-slate-500">Manage door models, product categories, and dealer directory</p>
        </div>
        {activeTab === 'doors' && (
          <button
            type="button"
            onClick={() => setShowAddDoorModal(true)}
            className="px-4 py-2 rounded-xl bg-[#14283F] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#1D3854]"
          >
            <Plus className="w-4 h-4" /> Add Door Model
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'doors', label: 'Door Adding & Models', icon: Layers, count: catalogList.length },
          { id: 'categories', label: 'Categories', icon: Tag, count: allCategories.length },
          { id: 'dealers', label: 'Dealers', icon: Store, count: dealerList.length }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                isActive ? 'bg-[#14283F] text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      {(activeTab === 'doors' || activeTab === 'dealers') && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'doors' ? 'Search door model...' : 'Search dealer name, region, code...'}
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none"
            />
          </div>
          {activeTab === 'doors' && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-medium"
            >
              <option value="all">All Categories</option>
              {allCategories.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* TAB 1: Door Models */}
      {activeTab === 'doors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDoors.map(door => (
            <div key={door.id || door.model} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{door.model}</h3>
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                    {door.category || 'Standard Series'}
                  </span>
                </div>
                {door.id && (
                  <button
                    type="button"
                    onClick={() => deleteDoorModel(door.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    title="Delete door model"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Variants: {(door.variants || []).length}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Categories */}
      {activeTab === 'categories' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
          <form onSubmit={handleAddCategory} className="flex items-center gap-2 max-w-md">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New category name..."
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#14283F] text-white text-xs font-bold hover:bg-[#1D3854]"
            >
              Add Category
            </button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {allCategories.map(cat => {
              const count = catalogList.filter(d => (d.category || 'Standard Series') === cat).length;
              const isEditing = editingCategory === cat;
              return (
                <div key={cat} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 flex-1">
                      <input
                        type="text"
                        value={editingCategoryValue}
                        onChange={(e) => setEditingCategoryValue(e.target.value)}
                        className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditCategory(cat)}
                        className="p-1 rounded-lg bg-emerald-600 text-white"
                        title="Save"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="p-1 rounded-lg bg-slate-200 text-slate-700"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-slate-900 truncate">{cat}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-slate-200">
                          {count}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(cat);
                            setEditingCategoryValue(cat);
                          }}
                          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200"
                          title="Edit category"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete category"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Dealers */}
      {activeTab === 'dealers' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4">Dealer Name</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Region / State</th>
              </tr>
            </thead>
            <tbody>
              {filteredDealers.map(d => (
                <tr key={d.id || d.name} className="border-b border-slate-100">
                  <td className="py-3 px-4 font-bold text-slate-900">{d.name}</td>
                  <td className="py-3 px-4 text-slate-600">{d.dealerCode || d.id}</td>
                  <td className="py-3 px-4 text-slate-600">{d.region || d.state || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Door Modal */}
      {showAddDoorModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Add Door Model</h3>
              <button type="button" onClick={() => setShowAddDoorModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleAddDoor} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Model Code *</label>
                <input
                  type="text"
                  required
                  value={newModelCode}
                  onChange={(e) => setNewModelCode(e.target.value)}
                  placeholder="e.g. SRK 505"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={newModelCategory}
                  onChange={(e) => setNewModelCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                >
                  {allCategories.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Default Size Variant</label>
                <input
                  type="text"
                  value={newModelSize}
                  onChange={(e) => setNewModelSize(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingDoor}
                  className="flex-1 py-2 rounded-xl bg-[#14283F] text-white text-xs font-bold disabled:opacity-50"
                >
                  {savingDoor ? 'Saving...' : 'Save Door Model'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddDoorModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
