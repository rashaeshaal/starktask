import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Edit2, Check, X, Layers } from 'lucide-react';

const naturalSort = (a, b) =>
  String(a.model || '').localeCompare(String(b.model || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });

export default function DoorModelsTab({
  catalogList,
  loading,
  allCategories,
  selectedCategory,
  setSelectedCategory,
  searchQuery,
  setSearchQuery,
  onOpenAddDoor,
  onDeleteDoor,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory
}) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingValue, setEditingValue] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [confirmDeleteDoorId, setConfirmDeleteDoorId] = useState(null);

  const categoryCounts = useMemo(() => {
    const map = {};
    allCategories.forEach(c => { map[c] = 0; });
    catalogList.forEach(d => {
      const cat = d.category || 'Standard Series';
      map[cat] = (map[cat] || 0) + 1;
    });
    return map;
  }, [catalogList, allCategories]);

  const filteredDoors = useMemo(() => {
    return catalogList
      .filter(d => {
        if (selectedCategory !== 'all' && (d.category || 'Standard Series') !== selectedCategory) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            (d.model || '').toLowerCase().includes(q) ||
            (d.category || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort(naturalSort);
  }, [catalogList, selectedCategory, searchQuery]);

  const groupedDoors = useMemo(() => {
    if (selectedCategory !== 'all') return null;
    const groups = {};
    filteredDoors.forEach(d => {
      const cat = d.category || 'Standard Series';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(d);
    });
    return Object.entries(groups);
  }, [filteredDoors, selectedCategory]);

  const handleCategorySubmit = (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    onAddCategory(trimmed);
    setNewCategoryName('');
    setCategoryError('');
  };

  const handleTryDeleteCategory = (cat) => {
    const count = categoryCounts[cat] || 0;
    if (count > 0) {
      setCategoryError(
        `Cannot delete "${cat}". Move its ${count} model${count === 1 ? '' : 's'} to another category first.`
      );
      return;
    }
    setCategoryError('');
    onDeleteCategory(cat);
  };

  const renderTile = (door) => {
    const doorKey = door.id || door.model;
    const isConfirming = confirmDeleteDoorId === doorKey;
    return (
      <div
        key={doorKey}
        className="group relative bg-white border border-[#E2E8F0] rounded-[12px] p-3.5 flex flex-col justify-between gap-2 hover:border-[#1D63D8]/50 transition"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="text-[14px] font-bold text-[#0F172A] break-words">{door.model}</h4>
            <p className="text-[12px] text-[#64748B] tabular-nums mt-0.5">
              {(door.variants || []).length} variant{(door.variants || []).length === 1 ? '' : 's'}
            </p>
          </div>
          {door.id && !isConfirming && (
            <button
              type="button"
              onClick={() => setConfirmDeleteDoorId(doorKey)}
              aria-label={`Delete ${door.model}`}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[8px] text-[#64748B] hover:text-rose-600 hover:bg-rose-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8] transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {isConfirming && (
          <div className="flex items-center gap-1.5 pt-1 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                onDeleteDoor(door.id);
                setConfirmDeleteDoorId(null);
              }}
              className="flex-1 py-1 px-2 rounded-[8px] bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteDoorId(null)}
              className="flex-1 py-1 px-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] text-[11px] font-semibold hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-5 items-start">
      {/* Mobile / Tablet (<1024px) Category Dropdown */}
      <div className="lg:hidden bg-white border border-[#E2E8F0] rounded-[12px] p-3 space-y-2">
        <label className="block text-[12px] font-semibold text-[#64748B]">Category</label>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
        >
          <option value="all">All models ({catalogList.length})</option>
          {allCategories.map(cat => (
            <option key={cat} value={cat}>
              {cat} ({categoryCounts[cat] || 0})
            </option>
          ))}
        </select>
      </div>

      {/* Desktop (>=1024px) 260px Category Panel */}
      <aside className="hidden lg:flex flex-col bg-white border border-[#E2E8F0] rounded-[12px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E8F0]">
          <h3 className="text-[13px] font-bold text-[#0F172A]">Categories</h3>
        </div>

        {categoryError && (
          <div className="mx-3 mt-3 p-2.5 rounded-[8px] bg-rose-50 border border-rose-200 text-[12px] text-rose-700 flex items-start justify-between gap-2">
            <span>{categoryError}</span>
            <button
              type="button"
              onClick={() => setCategoryError('')}
              aria-label="Dismiss error"
              className="text-rose-500 hover:text-rose-800 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="p-2 space-y-0.5 max-h-[460px] overflow-y-auto">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`w-full px-3 py-2 rounded-[8px] text-[13px] font-semibold flex items-center justify-between gap-2 text-left transition focus:outline-none focus:ring-2 focus:ring-[#1D63D8] ${
              selectedCategory === 'all'
                ? 'bg-[#1D63D8]/10 text-[#1D63D8]'
                : 'text-[#0F172A] hover:bg-slate-50'
            }`}
          >
            <span className="break-words">All models</span>
            <span className="text-[12px] tabular-nums shrink-0">{catalogList.length}</span>
          </button>

          {allCategories.map(cat => {
            const isActive = selectedCategory === cat;
            const isEditing = editingCategory === cat;
            return (
              <div
                key={cat}
                className={`group rounded-[8px] px-2 py-1.5 flex items-center justify-between gap-1.5 transition ${
                  isActive ? 'bg-[#1D63D8]/10 text-[#1D63D8]' : 'text-[#0F172A] hover:bg-slate-50'
                }`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1 flex-1">
                    <input
                      type="text"
                      value={editingValue}
                      onChange={(e) => setEditingValue(e.target.value)}
                      className="w-full px-2 py-1 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onRenameCategory(cat, editingValue);
                        setEditingCategory(null);
                      }}
                      aria-label="Save category name"
                      className="p-1 rounded-[8px] bg-[#152440] text-white"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCategory(null)}
                      aria-label="Cancel rename"
                      className="p-1 rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className="flex-1 text-left text-[13px] font-medium break-words py-0.5 px-1 rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                    >
                      {cat}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategory(cat);
                          setEditingValue(cat);
                        }}
                        aria-label={`Rename ${cat}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[8px] text-[#64748B] hover:text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTryDeleteCategory(cat)}
                        aria-label={`Delete ${cat}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[8px] text-[#64748B] hover:text-rose-600 focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <span className="text-[12px] text-[#64748B] tabular-nums pl-0.5">
                        {categoryCounts[cat] || 0}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleCategorySubmit} className="p-3 border-t border-[#E2E8F0] flex items-center gap-1.5">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Add category..."
            className="flex-1 min-w-0 px-2.5 py-1.5 text-[13px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          />
          <button
            type="submit"
            aria-label="Add category"
            className="p-1.5 rounded-[8px] bg-[#152440] text-white hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>
      </aside>

      {/* Right: Toolbar + Compact Tiles */}
      <div className="space-y-4 min-w-0">
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search door model..."
              className="w-full pl-9 pr-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[13px] text-[#64748B] tabular-nums">
              {filteredDoors.length} model{filteredDoors.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={onOpenAddDoor}
              className="px-3.5 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            >
              <Plus className="w-4 h-4" /> Add door model
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
            {[1, 2, 3, 4, 5, 6].map(n => (
              <div key={n} className="h-20 bg-white border border-[#E2E8F0] rounded-[12px] animate-pulse" />
            ))}
          </div>
        ) : filteredDoors.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-10 text-center space-y-3">
            <Layers className="w-8 h-8 text-[#64748B] mx-auto" />
            <div className="space-y-1">
              <p className="text-[14px] font-semibold text-[#0F172A]">
                {searchQuery.trim() ? 'No matching door models' : 'No door models yet'}
              </p>
              <p className="text-[13px] text-[#64748B]">
                {searchQuery.trim()
                  ? 'Try a different search term or clear your filter.'
                  : 'Add your first door model to get started.'}
              </p>
            </div>
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A] hover:bg-slate-50"
              >
                Clear search
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAddDoor}
                className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854]"
              >
                Add door model
              </button>
            )}
          </div>
        ) : groupedDoors ? (
          <div className="space-y-5">
            {groupedDoors.map(([cat, items]) => (
              <section key={cat} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-bold text-[#0F172A]">{cat}</h4>
                  <span className="text-[12px] text-[#64748B] tabular-nums">{items.length}</span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
                  {items.map(renderTile)}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
            {filteredDoors.map(renderTile)}
          </div>
        )}
      </div>
    </div>
  );
}
