import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { addDoc, collection, deleteDoc, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { Plus, Upload, Trash2, Edit2, Check, X } from 'lucide-react';
import { db } from './firebase';
import { subscribeToDoorCatalog, saveDoorModel, deleteDoorModel } from './firestoreService';
import { STARK_DOOR_CATALOG } from './doorCatalog';
import { STARK_DEALER_DIRECTORY } from './dealerDirectory';
import DoorModelsTab from './catalog/DoorModelsTab';
import DealersTab from './catalog/DealersTab';
import {
  AddDoorModal,
  ViewDealerModal,
  EditDealerModal,
  AddDealerModal,
  DealerActionReasonModal,
  ImportResultModal
} from './catalog/CatalogModals';

export default function CatalogAndDealersView({ currentUser, dealers = [] }) {
  const [activeTab, setActiveTab] = useState('doors');
  const [doorCatalog, setDoorCatalog] = useState([]);
  const [loadingDoors, setLoadingDoors] = useState(true);

  const [doorSearch, setDoorSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [dealerSearch, setDealerSearch] = useState('');

  // Add Door Modal state
  const [showAddDoorModal, setShowAddDoorModal] = useState(false);
  const [newModelCode, setNewModelCode] = useState('');
  const [newModelCategory, setNewModelCategory] = useState('Standard Series');
  const [newModelSize, setNewModelSize] = useState('2050X880X70X5" SL');
  const [savingDoor, setSavingDoor] = useState(false);

  // Imported Excel Dealers state
  const [importedDealers, setImportedDealers] = useState(() => {
    try {
      const saved = localStorage.getItem('stark_imported_dealers');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [importMessage, setImportMessage] = useState('');
  const [viewDealer, setViewDealer] = useState(null);
  const [editDealer, setEditDealer] = useState(null);
  const [dealerActionTarget, setDealerActionTarget] = useState(null);
  const [dealerActionReason, setDealerActionReason] = useState('');
  const [dealerActionBusy, setDealerActionBusy] = useState(false);
  const [showAddDealerModal, setShowAddDealerModal] = useState(false);
  const [newDealer, setNewDealer] = useState({
    'Customer Name': '',
    'Phone': '',
    'Address': '',
    'Shop Name': '',
    'Customer Type': '',
    'Type': 'Dealer',
    'State': '',
    'District': ''
  });

  // Dynamic Handles state (Firestore collection: doorHandles)
  const [handlesList, setHandlesList] = useState([]);
  const [newHandleName, setNewHandleName] = useState('');
  const [editingHandle, setEditingHandle] = useState(null);
  const [editingHandleVal, setEditingHandleVal] = useState('');
  const [showAddHandleModal, setShowAddHandleModal] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'doorHandles'), (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setHandlesList(items);
    });
    return () => unsub();
  }, []);
  const [newCatInput, setNewCatInput] = useState('');
  const [editingCat, setEditingCat] = useState(null);
  const [editingCatVal, setEditingCatVal] = useState('');

  // Dynamic Categories state
  const [customCategories, setCustomCategories] = useState(() => {
    try {
      const saved = localStorage.getItem('stark_door_categories');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsub = subscribeToDoorCatalog((data) => {
      setDoorCatalog(data);
      setLoadingDoors(false);
    });
    return () => unsub && unsub();
  }, []);

  const catalogList = doorCatalog.length > 0 ? doorCatalog : STARK_DOOR_CATALOG;
  const dealerList = importedDealers.length > 0
    ? importedDealers
    : dealers.length > 0
      ? dealers
      : STARK_DEALER_DIRECTORY;

  const allCategories = useMemo(() => {
    const fromCatalog = catalogList.map(d => d.category || 'Standard Series');
    return Array.from(new Set([...customCategories, ...fromCatalog]));
  }, [catalogList, customCategories]);

  const updateDealersList = (updater) => {
    const base = importedDealers.length > 0 ? importedDealers : (dealers.length > 0 ? dealers : STARK_DEALER_DIRECTORY);
    const next = typeof updater === 'function' ? updater(base) : updater;
    setImportedDealers(next);
    localStorage.setItem('stark_imported_dealers', JSON.stringify(next));
  };

  const handleToggleDealerStatus = (dealer, idx) => {
    updateDealersList(list =>
      list.map((d, i) => {
        if ((d.id && dealer.id && d.id === dealer.id) || i === idx) {
          const current = (d['Status'] || d.status || 'Active').toLowerCase();
          const nextStatus = current === 'active' ? 'Inactive' : 'Active';
          return { ...d, Status: nextStatus, status: nextStatus };
        }
        return d;
      })
    );
  };

  const handleDeleteDealer = (dealer, idx) => {
    updateDealersList(list =>
      list.filter((d, i) => !((d.id && dealer.id && d.id === dealer.id) || i === idx))
    );
  };

  const handleSaveEditDealer = (e) => {
    e.preventDefault();
    if (!editDealer) return;
    updateDealersList(list =>
      list.map((d, i) =>
        (d.id && editDealer.id && d.id === editDealer.id) || i === editDealer._idx
          ? { ...editDealer, name: editDealer['Customer Name'] || editDealer.name }
          : d
      )
    );
    setEditDealer(null);
  };

  const handleConfirmDealerAction = async (e) => {
    e.preventDefault();
    if (!dealerActionTarget || !dealerActionReason.trim()) return;
    const { dealer, idx, action } = dealerActionTarget;
    setDealerActionBusy(true);
    try {
      if (action === 'delete') {
        handleDeleteDealer(dealer, idx);
      } else {
        handleToggleDealerStatus(dealer, idx);
      }
      await addDoc(collection(db, 'dealerActionLogs'), {
        dealerId: dealer.id || '',
        dealerName: dealer['Customer Name'] || dealer.name || 'Dealer',
        action,
        reason: dealerActionReason.trim(),
        targetRole: 'Director Operations',
        requestedBy: currentUser?.fullName || currentUser?.name || 'Staff',
        createdAt: new Date().toISOString()
      });
    } catch {
      // Local action already applied
    } finally {
      setDealerActionBusy(false);
      setDealerActionTarget(null);
      setDealerActionReason('');
    }
  };

  const handleImportHandlesExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      let headerIdx = rawRows.findIndex(r =>
        Array.isArray(r) && r.some(c => String(c).trim().toUpperCase() === 'HANDLE NAME')
      );
      if (headerIdx === -1) headerIdx = 0;
      const headers = rawRows[headerIdx].map(h => String(h).trim().toUpperCase());
      const nameCol = headers.indexOf('HANDLE NAME');
      const codeCol = headers.indexOf('CODE');
      const parsed = rawRows
        .slice(headerIdx + 1)
        .filter(r => Array.isArray(r) && (nameCol >= 0 ? String(r[nameCol] || '').trim() !== '' : r.some(c => String(c).trim() !== '')))
        .map((r, idx) => ({
          id: `imp_h_${Date.now()}_${idx}`,
          code: codeCol >= 0 ? String(r[codeCol] || '').trim() : '',
          name: nameCol >= 0 ? String(r[nameCol] || '').trim() : String(r[0] || '').trim(),
          createdAt: new Date().toISOString()
        }))
        .filter(h => h.name);

      if (parsed.length === 0) {
        setImportMessage('No handle rows found in this file.');
        return;
      }

      setHandlesList(prev => {
        const existingNames = new Set(prev.map(h => (h.name || '').toLowerCase()));
        const fresh = parsed.filter(h => !existingNames.has(h.name.toLowerCase()));
        const next = [...prev, ...fresh];
        localStorage.setItem('stark_door_handles', JSON.stringify(next));
        return next;
      });

      for (const h of parsed) {
        try {
          await addDoc(collection(db, 'doorHandles'), {
            name: h.name,
            code: h.code,
            createdAt: h.createdAt
          });
        } catch {
          // saved locally
        }
      }
      setImportMessage(`Imported ${parsed.length} handles successfully.`);
    } catch (err) {
      setImportMessage(`Import failed: ${err.message || 'Invalid file'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleImportDealersExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      let headerIdx = rawRows.findIndex(r =>
        Array.isArray(r) && r.some(cell => String(cell).trim().toLowerCase() === 'customer name' || String(cell).trim().toLowerCase() === 'shop name')
      );
      if (headerIdx === -1) headerIdx = 0;
      const headers = rawRows[headerIdx].map(h => String(h).trim());
      const parsed = rawRows
        .slice(headerIdx + 1)
        .filter(r => Array.isArray(r) && r.some(cell => String(cell).trim() !== ''))
        .map((r, idx) => {
          const obj = {};
          headers.forEach((h, i) => {
            if (h) obj[h] = r[i] ?? '';
          });
          return {
            id: obj['#'] || `imp_${idx + 1}`,
            name: obj['Customer Name'] || obj['Shop Name'] || '',
            ...obj
          };
        });
      if (parsed.length === 0) {
        setImportMessage('No dealer rows found in this file. Please upload a valid Excel file with data.');
        return;
      }
      setImportedDealers(parsed);
      localStorage.setItem('stark_imported_dealers', JSON.stringify(parsed));
      setImportMessage(`Imported ${parsed.length} dealers successfully.`);
    } catch (err) {
      setImportMessage(`Import failed: ${err.message || 'Invalid file'}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleOpenAddDoor = () => {
    if (selectedCategory !== 'all') {
      setNewModelCategory(selectedCategory);
    } else if (allCategories.length > 0) {
      setNewModelCategory(allCategories[0]);
    }
    setShowAddDoorModal(true);
  };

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

  const handleAddCategory = (name) => {
    if (allCategories.includes(name)) return;
    const updated = [...customCategories, name];
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
  };

  const handleRenameCategory = (oldCat, newName) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const updated = customCategories.includes(oldCat)
      ? customCategories.map(c => (c === oldCat ? trimmed : c))
      : [...customCategories, trimmed];
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
    if (selectedCategory === oldCat) setSelectedCategory(trimmed);
  };

  const handleDeleteCategory = (cat) => {
    const updated = customCategories.filter(c => c !== cat);
    setCustomCategories(updated);
    localStorage.setItem('stark_door_categories', JSON.stringify(updated));
    if (selectedCategory === cat) setSelectedCategory('all');
  };

  return (
    <div className="min-h-full bg-[#F4F7FB] text-[14px] text-[#0F172A] space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold text-[#0F172A] leading-tight">Doors &amp; Dealers</h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Manage door models, categories, and the dealer directory
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'doors' ? (
            <button
              type="button"
              onClick={handleOpenAddDoor}
              className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            >
              <Plus className="w-4 h-4" /> Add door model
            </button>
          ) : (
            <>
              <label className="px-4 py-2 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] text-[13px] font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer focus-within:ring-2 focus-within:ring-[#1D63D8]">
                <Upload className="w-4 h-4" /> Import Excel
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportDealersExcel}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowAddDealerModal(true)}
                className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#1D3854] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
              >
                <Plus className="w-4 h-4" /> Add dealer
              </button>
            </>
          )}
        </div>
      </div>

      {/* Underline Tabs */}
      <div className="border-b border-[#E2E8F0] flex items-center gap-6 overflow-x-auto no-scrollbar">
        {[
          { id: 'doors', label: 'Door models', count: catalogList.length },
          { id: 'categories', label: 'Categories', count: allCategories.length },
          { id: 'handles', label: 'Handles', count: handlesList.length },
          { id: 'dealers', label: 'Dealers', count: dealerList.length }
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-[14px] font-semibold flex items-center gap-2 border-b-2 transition focus:outline-none ${
                isActive
                  ? 'border-[#1D63D8] text-[#1D63D8]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-[8px] text-[12px] tabular-nums ${
                  isActive ? 'bg-[#1D63D8]/10 text-[#1D63D8]' : 'bg-slate-200/70 text-[#64748B]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'doors' ? (
        <DoorModelsTab
          catalogList={catalogList}
          loading={loadingDoors}
          allCategories={allCategories}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          searchQuery={doorSearch}
          setSearchQuery={setDoorSearch}
          onOpenAddDoor={handleOpenAddDoor}
          onDeleteDoor={deleteDoorModel}
          onAddCategory={handleAddCategory}
          onRenameCategory={handleRenameCategory}
          onDeleteCategory={handleDeleteCategory}
        />
      ) : activeTab === 'categories' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newCatInput.trim();
              if (!trimmed) return;
              handleAddCategory(trimmed);
              setNewCatInput('');
            }}
            className="flex items-center gap-2 max-w-md"
          >
            <input
              type="text"
              value={newCatInput}
              onChange={(e) => setNewCatInput(e.target.value)}
              placeholder="New category name..."
              className="flex-1 px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854]"
            >
              Add category
            </button>
          </form>
          <div className="border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
            <table className="w-full text-left text-[14px] border-collapse">
              <thead className="bg-[#F4F7FB] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-4 w-14">#</th>
                  <th className="py-2.5 px-4">Category name</th>
                  <th className="py-2.5 px-4">Models</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {allCategories.map((cat, idx) => {
                  const count = catalogList.filter(d => (d.category || 'Standard Series') === cat).length;
                  const isEditing = editingCat === cat;
                  return (
                    <tr key={cat} className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F4F7FB]/60">
                      <td className="py-2.5 px-4 text-[#64748B] tabular-nums">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F172A]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingCatVal}
                            onChange={(e) => setEditingCatVal(e.target.value)}
                            className="w-full max-w-xs px-2.5 py-1 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white"
                          />
                        ) : (
                          cat
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[#64748B] tabular-nums">{count}</td>
                      <td className="py-2.5 px-4 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={() => { handleRenameCategory(cat, editingCatVal); setEditingCat(null); }} className="p-1.5 rounded-[8px] bg-[#152440] text-white" aria-label="Save"><Check className="w-3.5 h-3.5" /></button>
                            <button type="button" onClick={() => setEditingCat(null)} className="p-1.5 rounded-[8px] border border-[#E2E8F0] bg-white" aria-label="Cancel"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={() => { setEditingCat(cat); setEditingCatVal(cat); }} className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100" aria-label={`Edit ${cat}`}><Edit2 className="w-3.5 h-3.5" /></button>
                            {count === 0 && (
                              <button type="button" onClick={() => handleDeleteCategory(cat)} className="p-1.5 rounded-[8px] text-[#64748B] hover:text-rose-600 hover:bg-rose-50" aria-label={`Delete ${cat}`}><Trash2 className="w-3.5 h-3.5" /></button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'handles' ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[12px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-bold text-[#0F172A]">Door handles</h3>
            <div className="flex items-center gap-2">
              <label className="px-4 py-2 rounded-[8px] bg-white border border-[#E2E8F0] text-[#0F172A] text-[13px] font-semibold flex items-center gap-1.5 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-4 h-4" /> Import Excel
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportHandlesExcel}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowAddHandleModal(true)}
                className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold flex items-center gap-1.5 hover:bg-[#1D3854]"
              >
                <Plus className="w-4 h-4" /> Add handle
              </button>
            </div>
          </div>
          <div className="border border-[#E2E8F0] rounded-[12px] overflow-x-auto">
            <table className="w-full text-left text-[14px] border-collapse">
              <thead className="bg-[#F4F7FB] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#64748B]">
                <tr>
                  <th className="py-2.5 px-4 w-14">#</th>
                  <th className="py-2.5 px-4">Handle name</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {handlesList.map((h, idx) => {
                  const isEditing = editingHandle === h.id;
                  return (
                    <tr key={h.id} className="border-b border-[#E2E8F0] last:border-b-0 hover:bg-[#F4F7FB]/60">
                      <td className="py-2.5 px-4 text-[#64748B] tabular-nums">{idx + 1}</td>
                      <td className="py-2.5 px-4 font-semibold text-[#0F172A]">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingHandleVal}
                            onChange={(e) => setEditingHandleVal(e.target.value)}
                            className="w-full max-w-xs px-2.5 py-1 text-[13px] border border-[#E2E8F0] rounded-[8px] bg-white"
                          />
                        ) : (
                          h.name
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const trimmed = editingHandleVal.trim();
                                if (!trimmed) return;
                                await updateDoc(doc(db, 'doorHandles', h.id), { name: trimmed });
                                setEditingHandle(null);
                              }}
                              className="p-1.5 rounded-[8px] bg-[#152440] text-white"
                              aria-label="Save"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => setEditingHandle(null)} className="p-1.5 rounded-[8px] border border-[#E2E8F0] bg-white" aria-label="Cancel"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={() => { setEditingHandle(h.id); setEditingHandleVal(h.name); }} className="p-1.5 rounded-[8px] text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100" aria-label={`Edit ${h.name}`}><Edit2 className="w-3.5 h-3.5" /></button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteDoc(doc(db, 'doorHandles', h.id));
                              }}
                              className="p-1.5 rounded-[8px] text-[#64748B] hover:text-rose-600 hover:bg-rose-50"
                              aria-label={`Delete ${h.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <DealersTab
          dealers={dealerList}
          searchQuery={dealerSearch}
          setSearchQuery={setDealerSearch}
          onViewDealer={setViewDealer}
          onEditDealer={(d, idx) =>
            setEditDealer({
              ...d,
              _idx: idx,
              'Customer Name': d['Customer Name'] || d.name || '',
              'Phone': d['Phone'] || d.phone || '',
              'Address': d['Address'] || d.address || '',
              'Shop Name': d['Shop Name'] || d.name || '',
              'Customer Type': d['Customer Type'] || d.region || '',
              'Type': d['Type'] || 'Dealer',
              'State': d['State'] || d.state || d.region || '',
              'District': d['District'] || d.district || '',
              'Sales Person': d['Sales Person'] || d.assignedStaff || d.assignedTo || ''
            })
          }
          onActionDealer={(dealer, idx, action) => {
            setDealerActionTarget({ dealer, idx, action });
            setDealerActionReason('');
          }}
          onOpenAddDealer={() => setShowAddDealerModal(true)}
        />
      )}

      {/* Modals */}
      <AddDoorModal
        open={showAddDoorModal}
        onClose={() => setShowAddDoorModal(false)}
        onSubmit={handleAddDoor}
        modelCode={newModelCode}
        setModelCode={setNewModelCode}
        category={newModelCategory}
        setCategory={setNewModelCategory}
        defaultSize={newModelSize}
        setDefaultSize={setNewModelSize}
        allCategories={allCategories}
        saving={savingDoor}
      />

      <ViewDealerModal dealer={viewDealer} onClose={() => setViewDealer(null)} />

      <EditDealerModal
        dealer={editDealer}
        setDealer={setEditDealer}
        onClose={() => setEditDealer(null)}
        onSubmit={handleSaveEditDealer}
      />

      <AddDealerModal
        open={showAddDealerModal}
        onClose={() => setShowAddDealerModal(false)}
        newDealer={newDealer}
        setNewDealer={setNewDealer}
        onSubmit={(e) => {
          e.preventDefault();
          if (!newDealer['Customer Name'].trim()) return;
          const entry = {
            id: `dlr_${Date.now()}`,
            name: newDealer['Customer Name'].trim(),
            Status: 'Active',
            status: 'Active',
            ...newDealer
          };
          updateDealersList(list => [entry, ...list]);
          setNewDealer({
            'Customer Name': '',
            'Phone': '',
            'Address': '',
            'Shop Name': '',
            'Customer Type': '',
            'Type': 'Dealer',
            'State': '',
            'District': ''
          });
          setShowAddDealerModal(false);
        }}
      />

      <DealerActionReasonModal
        target={dealerActionTarget}
        reason={dealerActionReason}
        setReason={setDealerActionReason}
        busy={dealerActionBusy}
        onClose={() => setDealerActionTarget(null)}
        onSubmit={handleConfirmDealerAction}
      />

      <ImportResultModal message={importMessage} onClose={() => setImportMessage('')} />

      {/* Add Handle Modal */}
      {showAddHandleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = newHandleName.trim();
              if (!trimmed) return;
              const tempId = `local_${Date.now()}`;
              setHandlesList(prev => {
                if (prev.some(h => (h.name || '').toLowerCase() === trimmed.toLowerCase())) return prev;
                const next = [...prev, { id: tempId, name: trimmed, createdAt: new Date().toISOString() }];
                localStorage.setItem('stark_door_handles', JSON.stringify(next));
                return next;
              });
              setNewHandleName('');
              setShowAddHandleModal(false);
              try {
                await addDoc(collection(db, 'doorHandles'), {
                  name: trimmed,
                  createdAt: new Date().toISOString()
                });
              } catch {
                // Already saved locally
              }
            }}
            className="bg-white max-w-md w-full rounded-[12px] border border-[#E2E8F0] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-[16px] font-bold text-[#0F172A]">Add handle</h3>
              <button type="button" onClick={() => setShowAddHandleModal(false)}>
                <X className="w-4 h-4 text-[#64748B]" />
              </button>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#0F172A] mb-1">Handle name *</label>
              <input
                type="text"
                required
                autoFocus
                value={newHandleName}
                onChange={(e) => setNewHandleName(e.target.value)}
                placeholder="e.g. LH (Left Hand), RH (Right Hand)"
                className="w-full px-3 py-2 text-[14px] border border-[#E2E8F0] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[#1D63D8]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setShowAddHandleModal(false)}
                className="px-4 py-2 rounded-[8px] border border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#0F172A]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[8px] bg-[#152440] text-white text-[13px] font-semibold hover:bg-[#1D3854]"
              >
                Save handle
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
