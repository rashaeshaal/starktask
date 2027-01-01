import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { 
  Package, Plus, Calendar, Clock, AlertTriangle, AlertCircle, 
  CheckCircle2, Search, Filter, ChevronRight, X, ArrowRight,
  ShieldCheck, FileText, Truck, DollarSign, Upload, Trash2, Check,
  Layers, Lock, Sparkles, Camera, Eye, Edit3
} from 'lucide-react';
import { arrayUnion, collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { canAccessSales, getSalesScope, filterBookingsByScope, filterDealersByScope } from './salesPermissions';
import { STARK_DEALER_DIRECTORY } from './dealerDirectory';
import { getEmployeeProfileByEmail } from './employeeDirectory';
import { createDealerBookingWithChain, subscribeToDoorCatalog, applyBookingEdit } from './firestoreService';
import { getTodayDateString, getDateOffset } from './dateUtils';
import { 
  STARK_DOOR_CATALOG, 
  getActiveDoorModels, 
  getModelVariants, 
  STARK_LOCK_TYPES, 
  STARK_FINISHES 
} from './doorCatalog';
import { deriveBookingTimeline } from './orderChainWorkflow';
import { BookingDoorReturns } from './components/DoorReturns';
import BookingEditRequestSection from './components/BookingEditRequestSection';
import DispatchRoutes from './DispatchRoutes';

export default function DealerBookingsView({ 
  currentUser, 
  bookings = [], 
  dealers = [],
  employees = [],
  tasks = [],
  onOpenAssignOrderModal,
  onOpenTaskDetails
}) {
  // Access check
  if (!canAccessSales(currentUser)) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 max-w-lg mx-auto space-y-3">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500">
          Dealer Bookings is restricted to Sales Department personnel and Executive Management.
        </p>
      </div>
    );
  }

  const userScope = getSalesScope(currentUser);
  const todayStr = getTodayDateString();

  // Only Sales Department personnel and Executive Directors can book orders
  const userDept = (currentUser?.department || currentUser?.departmentId || '').toLowerCase();
  const userRole = (currentUser?.role || '');
  const isSalesPerson = userDept === 'sales' || ['CSO', 'SSM', 'ASM', 'Sales Coordinator', 'Sales Executive', 'Executive Director', 'Director Operations'].includes(userRole);

  // Scoped datasets
  const scopedBookings = useMemo(() => {
    return filterBookingsByScope(bookings, currentUser, employees);
  }, [bookings, currentUser, employees]);

  const scopedDealers = useMemo(() => {
    const linkedDealers = filterDealersByScope(dealers, currentUser, employees);
    if (linkedDealers.length > 0) return linkedDealers;
    const scopedDirectory = filterDealersByScope(STARK_DEALER_DIRECTORY, currentUser, employees);
    if (scopedDirectory.length > 0) return scopedDirectory;

    // Legacy directory entries name their sales coordinator instead of storing an account ID.
    // Only use the name from the verified employee directory, never the editable profile name.
    const directoryEmployee = getEmployeeProfileByEmail(currentUser?.email);
    const staffName = String(directoryEmployee?.fullName || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!staffName) return [];
    return STARK_DEALER_DIRECTORY.filter(dealer =>
      String(dealer.assignedStaff || '').trim().toLowerCase().replace(/\s+/g, ' ') === staffName
    );
  }, [dealers, currentUser, employees]);

  // Tab Filter: 'today' | 'week' | 'due_soon' | 'overdue' | 'all'
  const isTransportUser = (currentUser?.department || currentUser?.departmentId || '').toLowerCase().includes('transport') ||
                          ['Transport Manager', 'Transport Coordinator', 'Driver', 'Delivery Partner'].includes(currentUser?.role);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDealerFilter, setSelectedDealerFilter] = useState('all');
  const [selectedDateFilter, setSelectedDateFilter] = useState(isTransportUser ? '' : todayStr);

  const [isImporting, setIsImporting] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [drawerBooking, setDrawerBooking] = useState(null);
  const [salesRoutes, setSalesRoutes] = useState([]);
  const [newRouteName, setNewRouteName] = useState('');
  const [draggedBookingId, setDraggedBookingId] = useState(null);
  const [importResultModal, setImportResultModal] = useState(null);
  const [doorHandles, setDoorHandles] = useState([]);

  React.useEffect(() => {
    const unsub = onSnapshot(collection(db, 'doorHandles'), (snap) => {
      setDoorHandles(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const handleDownloadTemplate = () => {
    const sample = [{
      'SI': 1,
      'DOOR': 'SRK 20 2050*1200*70*6" MO RH',
      'RH/LH': 'RH',
      'QTY': 1,
      'NAME AND ADDRRES': 'Abhijith, Sobhana Mandiram, Trivandrum Phone: 8921273740 695541',
      'DEALER NAME': scopedDealers[0]?.name || 'AZZARO EXPERIENCE CENTER'
    }];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BookingsTemplate');
    XLSX.writeFile(wb, 'stark_door_bookings_template.xlsx');
  };

  const handleBulkImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const headerIdx = rawRows.findIndex(r =>
        Array.isArray(r) && r.some(c => {
          const s = String(c).trim().toUpperCase();
          return s === 'DOOR' || s === 'DEALER NAME';
        })
      );
      const rows = headerIdx >= 0
        ? rawRows.slice(headerIdx + 1)
            .filter(r => Array.isArray(r) && r.some(c => String(c).trim() !== ''))
            .map(r => {
              const obj = {};
              rawRows[headerIdx].forEach((h, i) => {
                const key = String(h).trim();
                if (key) obj[key] = r[i] ?? '';
              });
              return obj;
            })
        : XLSX.utils.sheet_to_json(ws);

      let created = 0;
      let lastDealerName = '';
      let lastNameAddr = '';
      for (const row of rows) {
        const rawDealer = String(row['DEALER NAME'] || row['Dealer Name'] || row.dealerName || '').trim();
        if (rawDealer) lastDealerName = rawDealer;
        const dealerName = rawDealer || lastDealerName;
        const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const matchedDealer =
          scopedDealers.find(d => d.name?.toLowerCase() === dealerName.toLowerCase()) ||
          scopedDealers.find(d => norm(d.name).includes(norm(dealerName)) || norm(dealerName).includes(norm(d.name)));
        const dealerObj = matchedDealer || (dealerName ? {
          id: `dlr_${norm(dealerName)}`,
          name: dealerName,
          dealerCode: dealerName,
          region: '',
          address: ''
        } : scopedDealers[0]);
        if (!dealerObj) continue;

        const qty = Math.max(1, parseInt(row['QTY'] || row['Quantity'] || row.quantity || 1, 10) || 1);
        const bDate = String(row['Booking Date'] || todayStr).slice(0, 10);
        const rDate = String(row['Required By Date'] || getDateOffset(3)).slice(0, 10);

        let model = String(row['Door Model'] || '').trim();
        let size = String(row['Size'] || '').trim();
        let hand = String(row['RH/LH'] || row['LH/RH'] || row['Door Hand (LH/RH)'] || '').trim().toUpperCase();

        const rawDoor = row['DOOR'] || row['PRODUCT NAME'];
        if (rawDoor) {
          const doorText = String(rawDoor).replace(/\r?\n/g, ' ').trim();
          const modelMatch = doorText.match(/^(SRK\s*\d+)/i);
          model = modelMatch ? modelMatch[1].toUpperCase().replace(/\s+/, ' ') : doorText.split(/\s+/)[0] || 'SRK 001';
          const rest = modelMatch ? doorText.slice(modelMatch[0].length).trim() : doorText.slice(model.length).trim();
          if (!hand) {
            const handMatch = rest.match(/\b(RH|LH)\b/i);
            if (handMatch) hand = handMatch[1].toUpperCase();
          }
          size = rest.replace(/\b(RH|LH)\b/gi, '').trim() || size || '2050X880X70X5" SL';
        }
        model = model || 'SRK 001';
        size = size || '2050X880X70X5" SL';
        hand = hand === 'RH' ? 'RH' : 'LH';

        const category = String(row['Category'] || 'Standard').trim();
        const rawAddr = String(row['NAME AND ADDRRES'] || row['NAME AND ADDRESS'] || row['ADDRESS'] || '').trim();
        const rawPin = String(row['PINCODE'] || row['Pincode'] || '').trim();
        const rawNameAddr = [rawAddr, rawPin].filter(Boolean).join(' ').trim();
        if (rawNameAddr) lastNameAddr = rawNameAddr;
        const nameAddr = rawNameAddr || lastNameAddr;
        const phoneMatch = nameAddr.match(/(?:Phone\s*:?\s*)?(\d{10})/i);
        const pinMatch = nameAddr.match(/\b(\d{6})\b/);
        const sitePhone = String(row['Phone Number'] || (phoneMatch ? phoneMatch[1] : '')).trim();
        const pincode = String(row['Pincode'] || (pinMatch ? pinMatch[1] : '')).replace(/\D/g, '').slice(0, 6);
        const addressDetail = String(row['Address'] || nameAddr).trim();

        for (let i = 0; i < qty; i++) {
          await createDealerBookingWithChain({
            dealerId: dealerObj.id,
            dealerName: dealerObj.name,
            dealerCode: dealerObj.dealerCode || dealerObj.id,
            bookingDate: bDate,
            requiredBy: rDate,
            deliveryAddress: String(row['Site Address'] || addressDetail || dealerObj.address || ''),
            siteAddressDetail: addressDetail,
            sitePhone,
            sitePincode: pincode,
            lines: [{ model, hand, size, category, quantity: 1 }],
            totalQuantity: 1,
            bookedBy: currentUser?.id || currentUser?.uid,
            bookedByName: currentUser?.fullName || currentUser?.name || 'Sales'
          }, currentUser, employees);
          created++;
        }
      }
      setImportResultModal({
        type: 'success',
        message: `Imported ${created} individual door booking${created === 1 ? '' : 's'} successfully.`
      });
    } catch (err) {
      setImportResultModal({
        type: 'error',
        message: `Import failed: ${err.message || 'Invalid Excel/CSV file'}`
      });
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  // Add Booking Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingBookingId, setEditingBookingId] = useState(null);
  const [deleteTargetBooking, setDeleteTargetBooking] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [isDeletingBooking, setIsDeletingBooking] = useState(false);
  const [selectedDealerId, setSelectedDealerId] = useState('');
  const [bookingDate, setBookingDate] = useState(todayStr);
  const [requiredByDate, setRequiredByDate] = useState(() => getDateOffset(3));
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [siteAddressDetail, setSiteAddressDetail] = useState('');
  const [sitePhone, setSitePhone] = useState('');
  const [sitePincode, setSitePincode] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Door lines state (one or more items)
  const [doorLines, setDoorLines] = useState([
    { 
      id: 1, 
      model: 'SRK 001', 
      hand: 'LH',
      size: '2050X880X70X5" SL', 
      category: 'Standard',
      finish: STARK_FINISHES[0], 
      quantity: 1 
    }
  ]);

  // Dynamic Door Catalog from Firestore (fallback to STARK_DOOR_CATALOG)
  const [activeCatalog, setActiveCatalog] = useState(STARK_DOOR_CATALOG);
  React.useEffect(() => {
    const unsub = subscribeToDoorCatalog((models) => {
      if (models && models.length > 0) {
        const map = new Map();
        STARK_DOOR_CATALOG.forEach(item => map.set(item.model, item));
        models.forEach(item => map.set(item.model, item));
        setActiveCatalog(Array.from(map.values()));
      } else {
        setActiveCatalog(STARK_DOOR_CATALOG);
      }
    });
    return () => unsub();
  }, []);

  const getDynamicModelVariants = (modelName) => {
    const item = activeCatalog.find(d => d.model === modelName);
    return item ? item.variants : getModelVariants(modelName);
  };

  // Detail Drawer state
  const [selectedBookingId, setSelectedBookingId] = useState(null);
  const selectedBooking = useMemo(() => {
    if (!selectedBookingId) return null;
    return bookings.find(b => b.id === selectedBookingId) || null;
  }, [selectedBookingId, bookings]);
  const setSelectedBooking = (b) => setSelectedBookingId(b ? b.id : null);

  // Summary Strip Counters
  const summaryCounters = useMemo(() => {
    let todayBookings = 0;
    let doorsToday = 0;
    let dueThisWeek = 0;
    let overdueCount = 0;

    const sevenDaysOut = getDateOffset(7);

    scopedBookings.forEach(b => {
      const isBookedToday = (b.bookingDate || b.bookedAt || '').startsWith(todayStr);
      const isCompleted = b.status === 'Dispatched' || b.status === 'Completed';

      if (isBookedToday) {
        todayBookings++;
        doorsToday += parseInt(b.totalQuantity, 10) || (b.lines ? b.lines.length : 1);
      }

      if (!isCompleted && b.requiredBy) {
        if (b.requiredBy < todayStr) {
          overdueCount++;
        } else if (b.requiredBy <= sevenDaysOut) {
          dueThisWeek++;
        }
      }
    });

    return { todayBookings, doorsToday, dueThisWeek, overdueCount };
  }, [scopedBookings, todayStr]);

  // Filtered Bookings based on Tab and Search
  const filteredBookings = useMemo(() => {
    const threeDaysOut = getDateOffset(3);
    const sevenDaysOut = getDateOffset(7);

    return scopedBookings.filter(b => {
      const isCompleted = b.status === 'Dispatched' || b.status === 'Completed';

      if (selectedDateFilter) {
        const matchDate = (b.bookingDate || b.bookedAt || '').startsWith(selectedDateFilter);
        if (!matchDate) return false;
      } else if (activeTab === 'today') {
        const isToday = (b.bookingDate || b.bookedAt || '').startsWith(todayStr);
        if (!isToday) return false;
      } else if (activeTab === 'week') {
        if (!b.requiredBy || b.requiredBy < todayStr || b.requiredBy > sevenDaysOut) return false;
      } else if (activeTab === 'due_soon') {
        if (isCompleted || !b.requiredBy || b.requiredBy < todayStr || b.requiredBy > threeDaysOut) return false;
      } else if (activeTab === 'overdue') {
        if (isCompleted || !b.requiredBy || b.requiredBy >= todayStr) return false;
      }

      if (selectedDealerFilter !== 'all' && b.dealerId !== selectedDealerFilter && b.dealerName !== selectedDealerFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchDealer = (b.dealerName || '').toLowerCase().includes(q);
        const matchAddress = (b.deliveryAddress || '').toLowerCase().includes(q);
        const matchModel = (b.lines || []).some(l => (l.model || '').toLowerCase().includes(q));
        if (!matchDealer && !matchAddress && !matchModel) return false;
      }

      return true;
    }).sort((a, b) => {
      const toMs = item => {
        const v = item.bookedAt || item.createdAt || item.bookingDate;
        if (!v) return 0;
        if (v.toDate) return v.toDate().getTime();
        const t = new Date(v).getTime();
        return Number.isNaN(t) ? 0 : t;
      };
      return toMs(b) - toMs(a);
    });
  }, [scopedBookings, activeTab, selectedDealerFilter, selectedDateFilter, searchQuery, todayStr]);

  // Door line handlers
  const addDoorLine = () => {
    const defaultModel = activeCatalog[0]?.model || 'SRK 001';
    const variants = getDynamicModelVariants(defaultModel);
    const defaultSize = variants[0]?.size || '2050X880X70X5" SL';

    setDoorLines(prev => [
      ...prev,
      { 
        id: Date.now(), 
        model: defaultModel, 
        size: defaultSize, 
        lockType: STARK_LOCK_TYPES[0], 
        finish: STARK_FINISHES[0], 
        quantity: 1 
      }
    ]);
  };

  const removeDoorLine = (id) => {
    if (doorLines.length <= 1) return;
    setDoorLines(prev => prev.filter(l => l.id !== id));
  };

  const updateDoorLine = (id, field, val) => {
    setDoorLines(prev => prev.map(l => {
      if (l.id !== id) return l;

      // If model changed, also reset the size to the first active variant of that model
      if (field === 'model') {
        const variants = getDynamicModelVariants(val);
        const firstContinue = variants.find(v => v.status === 'CONTINUE');
        const defaultSize = firstContinue ? firstContinue.size : (variants[0]?.size || '');
        return {
          ...l,
          model: val,
          size: defaultSize
        };
      }

      return { ...l, [field]: val };
    }));
  };

  // Handle Create Booking Submission
  const handleOpenEditBookingModal = (booking) => {
    if (!booking) return;
    setEditingBookingId(booking.id);
    setSelectedDealerId(booking.dealerId || '');
    setBookingDate(booking.bookingDate || todayStr);
    setRequiredByDate(booking.requiredBy || booking.requiredByDate || getDateOffset(3));
    setCustomerName(booking.customerName || '');
    setSiteAddressDetail(booking.siteAddressDetail || booking.deliveryAddress || booking.customerAddress || booking.siteAddress || '');
    setSitePhone(booking.sitePhone || booking.phoneNumber || booking.customerPhone || '');
    setSitePincode(booking.pincode || '');
    if (Array.isArray(booking.lines) && booking.lines.length > 0) {
      setDoorLines(
        booking.lines.map((l, idx) => ({
          id: l.id || Date.now() + idx,
          model: l.model || 'SRK 001',
          hand: l.hand || 'LH',
          quantity: Number(l.quantity) || 1,
          size: l.size || l.sizeVariant || '2050X880X70X5" SL',
          category: l.category || 'Standard',
          otherProductType: l.otherProductType || ''
        }))
      );
    }
    setSelectedBookingId(null);
    setIsAddModalOpen(true);
  };

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!selectedDealerId) {
      setFormError('Please select a dealer from your scope.');
      return;
    }

    if (requiredByDate < bookingDate) {
      setFormError('Required-by date cannot be earlier than booking date.');
      return;
    }
    if (sitePincode && !/^\d{6}$/.test(sitePincode.trim())) {
      setFormError('Pincode must be exactly 6 digits (numbers only).');
      return;
    }

    const dealerObj = scopedDealers.find(d => d.id === selectedDealerId || d.name === selectedDealerId);
    if (!dealerObj) {
      setFormError('Invalid dealer selected.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (editingBookingId) {
        const mappedLines = doorLines.map((line) => ({
          ...line,
          hand: line.hand || 'LH',
          category: line.category || 'Standard'
        }));
        const totalQty = mappedLines.reduce((sum, l) => sum + (Number(l.quantity) || 1), 0);
        await applyBookingEdit(
          editingBookingId,
          {
            dealerId: dealerObj.id,
            dealerName: dealerObj.name,
            dealerCode: dealerObj.code || dealerObj.id,
            region: dealerObj.region || '',
            bookingDate,
            requiredBy: requiredByDate,
            deliveryAddress: deliveryAddress.trim() || dealerObj.address || dealerObj.region || '',
            customerName: customerName.trim(),
            siteAddressDetail: siteAddressDetail.trim(),
            sitePhone: sitePhone.trim(),
            sitePincode: sitePincode.trim(),
            notes: notes.trim(),
            totalQuantity: totalQty,
            lines: mappedLines
          },
          currentUser?.fullName || currentUser?.name || 'Sales'
        );
        setEditingBookingId(null);
        setIsAddModalOpen(false);
        return;
      }

      await createDealerBookingWithChain({
        dealerId: dealerObj.id,
        dealerName: dealerObj.name,
        dealerCode: dealerObj.code,
        region: dealerObj.region,
        bookingDate,
        requiredBy: requiredByDate,
        deliveryAddress: deliveryAddress.trim() || dealerObj.address || dealerObj.region,
        customerName: customerName.trim(),
        siteAddressDetail: siteAddressDetail.trim(),
        sitePhone: sitePhone.trim(),
        sitePincode: sitePincode.trim(),
        notes: notes.trim(),
        lines: doorLines.map((line) => ({
          ...line,
          hand: line.hand || 'LH',
          category: line.category || 'Standard'
        })),
        assignedTo: currentUser.fullName || currentUser.name,
        assignedToId: currentUser.id || currentUser.uid
      }, currentUser);

      setIsAddModalOpen(false);
      const firstModel = activeCatalog[0]?.model || 'SRK 001';
      const defaultVar = getDynamicModelVariants(firstModel)[0]?.size || '2050X880X70X5" SL';
      setDoorLines([{ id: 1, model: firstModel, size: defaultVar, lockType: STARK_LOCK_TYPES[0], finish: STARK_FINISHES[0], quantity: 1 }]);
      setNotes('');
      setDeliveryAddress('');
      setCustomerName('');
      setSiteAddressDetail('');
      setSitePhone('');
      setSitePincode('');
      setActiveTab('all');
    } catch (err) {
      console.error('Failed to create booking:', err);
      setFormError('Error logging booking and linked chain: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status Badge Helper
  const renderStatusPill = (booking) => {
    const isOverdue = booking.requiredBy && booking.requiredBy < todayStr && booking.status !== 'Dispatched';
    const isDueSoon = booking.requiredBy && booking.requiredBy <= getDateOffset(3) && booking.status !== 'Dispatched';

    if (booking.status === 'Payment Hold') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
          Payment Hold
        </span>
      );
    }
    if (booking.status === 'Pending Approval') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
          Pending Approval
        </span>
      );
    }
    if (booking.status === 'Dispatched') {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
          Dispatched
        </span>
      );
    }
    if (isOverdue) {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
          Overdue ({booking.status})
        </span>
      );
    }
    if (isDueSoon) {
      return (
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          Due in 3d ({booking.status})
        </span>
      );
    }

    return (
      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
        {booking.status}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dealer Door Bookings</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dealer orders and delivery status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <FileText className="w-4 h-4 text-slate-500" />
            <span>Template</span>
          </button>
          <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer">
            <Upload className="w-4 h-4 text-blue-600" />
            <span>{isImporting ? 'Importing...' : 'Import Excel / CSV'}</span>
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleBulkImport} disabled={isImporting} className="hidden" />
          </label>
          <button
            onClick={() => {
              if (scopedDealers.length > 0) setSelectedDealerId(scopedDealers[0].id);
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071D35] hover:bg-[#0B2A4A] text-white text-xs font-semibold shadow-2xs transition shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-sky-300" />
            <span>Add Booking</span>
          </button>
        </div>
      </div>

      {/* Summary Strip (4 Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-medium text-slate-500">Bookings Today</p>
          <p className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{summaryCounters.todayBookings}</p>
          <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Logged orders</p>
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-medium text-slate-500">Doors Booked Today</p>
          <p className="text-lg sm:text-xl font-bold text-[#14283F] mt-0.5">{summaryCounters.doorsToday}</p>
          <p className="text-[10px] text-slate-400 font-medium mt-0.5">Total units queued</p>
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-medium text-slate-500">Due This Week</p>
          <p className="text-lg sm:text-xl font-bold text-amber-600 mt-0.5">{summaryCounters.dueThisWeek}</p>
          <p className="text-[10px] text-amber-600 font-medium mt-0.5">Delivery milestone</p>
        </div>

        <div className="bg-white p-3 sm:p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-medium text-slate-500">Overdue Deliveries</p>
          <p className="text-lg sm:text-xl font-bold text-rose-600 mt-0.5">{summaryCounters.overdueCount}</p>
          <p className="text-[10px] text-rose-500 font-medium mt-0.5">Escalated to team</p>
        </div>
      </div>

      {/* Toolbar: Filter Tabs & Search */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        
        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {[
            { id: 'all', label: 'All Bookings' },
            { id: 'by_route', label: 'By Route' },
            { id: 'due_soon', label: 'Due Soon (≤3d)' },
            { id: 'overdue', label: 'Overdue' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeTab === tab.id
                  ? 'bg-[#14283F] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search, Date & Dealer Dropdown */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="date"
              value={selectedDateFilter}
              onChange={(e) => setSelectedDateFilter(e.target.value)}
              className="text-xs bg-transparent font-medium text-slate-800 focus:outline-none"
              title="Filter bookings by date"
            />
          </div>

          <div className="relative min-w-[180px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search dealer, model..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
            />
          </div>

          <select
            value={selectedDealerFilter}
            onChange={(e) => setSelectedDealerFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-700 focus:outline-none"
          >
            <option value="all">All Dealers</option>
            {scopedDealers.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Bookings Table / Cards or By Route */}
      {activeTab === 'by_route' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Plan &amp; Assign Routes</h3>
              <p className="text-xs text-slate-500">Create routes and assign bookings — Transport will see them automatically.</p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const name = newRouteName.trim();
                if (!name || salesRoutes.includes(name)) return;
                setSalesRoutes(prev => [...prev, name]);
                setNewRouteName('');
                await setDoc(doc(db, 'organizationSettings', 'transportRoutes'), {
                  routes: arrayUnion(name)
                }, { merge: true }).catch(() => {});
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newRouteName}
                onChange={(e) => setNewRouteName(e.target.value)}
                placeholder="Add route (e.g. Calicut)"
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Add
              </button>
            </form>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-3">
            {/* Unassigned column */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                const id = draggedBookingId || e.dataTransfer.getData('text/plain');
                if (!id) return;
                await updateDoc(doc(db, 'dealerBookings', id), { routeName: '' });
                setDraggedBookingId(null);
              }}
              className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-bold text-slate-800">Unassigned</span>
                <span className="text-xs font-semibold text-slate-400">
                  {scopedBookings.filter(b => !b.routeName).length}
                </span>
              </div>
              <div className="space-y-2 max-h-[460px] overflow-y-auto">
                {scopedBookings.filter(b => !b.routeName).map(b => (
                  <div
                    key={b.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', b.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedBookingId(b.id);
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs cursor-grab active:cursor-grabbing space-y-1"
                  >
                    <p className="font-bold text-slate-900 truncate">{b.dealerName || 'Dealer'}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {b.sitePincode ? `PIN ${b.sitePincode} · ` : ''}{b.totalQuantity || 1} doors
                    </p>
                    <select
                      value={b.routeName || ''}
                      onChange={async (e) => {
                        await updateDoc(doc(db, 'dealerBookings', b.id), { routeName: e.target.value });
                      }}
                      className="w-full mt-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                    >
                      <option value="">Unassigned</option>
                      {Array.from(new Set([...salesRoutes, ...scopedBookings.map(x => x.routeName).filter(Boolean)])).map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Route columns */}
            {Array.from(new Set([...salesRoutes, ...scopedBookings.map(b => b.routeName).filter(Boolean)])).map(route => {
              const routeBookings = scopedBookings.filter(b => b.routeName === route);
              return (
                <div
                  key={route}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async (e) => {
                    e.preventDefault();
                    const id = draggedBookingId || e.dataTransfer.getData('text/plain');
                    if (!id) return;
                    await updateDoc(doc(db, 'dealerBookings', id), { routeName: route });
                    setDraggedBookingId(null);
                  }}
                  className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold text-blue-700">{route}</span>
                    <span className="text-xs font-semibold text-slate-400">{routeBookings.length}</span>
                  </div>
                  <div className="space-y-2 max-h-[460px] overflow-y-auto">
                    {routeBookings.length === 0 ? (
                      <p className="py-8 text-center text-[11px] text-slate-400 border border-dashed border-slate-200 rounded-xl">
                        Drag orders here
                      </p>
                    ) : routeBookings.map(b => (
                      <div
                        key={b.id}
                        draggable
                        onDragStart={() => setDraggedBookingId(b.id)}
                        className="rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 text-xs cursor-grab active:cursor-grabbing space-y-1"
                      >
                        <p className="font-bold text-slate-900 truncate">{b.dealerName || 'Dealer'}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {b.sitePincode ? `PIN ${b.sitePincode} · ` : ''}{b.totalQuantity || 1} doors
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {filteredBookings.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Package className="w-10 h-10 mx-auto text-slate-300" />
            <p className="font-semibold text-slate-700">No bookings in this filter</p>
            <p className="text-xs">There are no door orders matching the selected scope or timeframe.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-slate-500 font-semibold">
                  <th className="py-3 px-4">Dealer Showroom</th>
                  <th className="py-3 px-4">Doors & Models</th>
                  <th className="py-3 px-4">Required-By Date</th>
                  <th className="py-3 px-4 text-center">Status Flow</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((booking, bIdx) => {
                  const totalUnits = booking.totalQuantity || (booking.lines ? booking.lines.reduce((s, l) => s + (parseInt(l.quantity, 10) || 1), 0) : 1);
                  const isOverdue = booking.requiredBy && booking.requiredBy < todayStr && booking.status !== 'Dispatched';

                  return (
                    <tr 
                      key={booking.id ? `${booking.id}-${bIdx}` : `booking-${bIdx}`}
                      onClick={() => setSelectedBooking(booking)}
                      className="hover:bg-slate-50/70 cursor-pointer transition"
                    >
                      {/* Dealer */}
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{booking.dealerName}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{booking.deliveryAddress || booking.region}</p>
                      </td>

                      {/* Doors */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">{totalUnits} Door(s)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                          {(booking.lines || []).map(l => `${l.quantity}x ${l.model}`).join(', ') || 'Standard Doors'}
                        </p>
                      </td>

                      {/* Required-by */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <Calendar className={`w-3.5 h-3.5 ${isOverdue ? 'text-rose-600' : 'text-slate-400'}`} />
                          <span className={`font-semibold ${isOverdue ? 'text-rose-600 font-bold' : 'text-slate-800'}`}>
                            {booking.requiredBy || 'Pending'}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          Booked: {booking.bookingDate || booking.bookedAt?.slice(0, 10)}
                          {(booking.bookedAt || booking.createdAt) && (
                            <> · {new Date(booking.bookedAt || booking.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</>
                          )}
                        </span>
                      </td>

                      {/* Status Flow */}
                      <td className="py-3 px-4 text-center">
                        {renderStatusPill(booking)}
                      </td>

                      {/* Open Chevron */}
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBooking(booking);
                            }}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerBooking(booking);
                            }}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                            title="Production & Dispatch Chain"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          {booking.editRequest?.status === 'approved' &&
                            booking.status !== 'Dispatched' &&
                            booking.status !== 'Delivered' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditBookingModal(booking);
                                }}
                                className="p-1.5 rounded-lg text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50"
                                title="Edit"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTargetBooking(booking);
                              setDeleteReason('');
                            }}
                            className="p-1.5 rounded-lg text-rose-600 hover:text-rose-800 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Booking Detail & Status History Centered Report Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="w-full max-w-3xl bg-white max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            
            <div className="p-5 bg-gradient-to-r from-[#14283F] to-[#1D4ED8] text-white rounded-t-2xl flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-base">{selectedBooking.dealerName}</h3>
                <p className="text-xs text-blue-100">Booking ID: {selectedBooking.id?.slice(0, 8)}</p>
              </div>
              <button onClick={() => setSelectedBooking(null)} className="p-1.5 rounded-xl text-blue-100 hover:text-white hover:bg-white/10 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {false && (() => {
                const timelineStages = deriveBookingTimeline(selectedBooking, tasks);
                return (
                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-slate-900 text-xs">Production & Dispatch Chain</p>
                      <span className="text-[10px] font-semibold text-slate-500">Live Stage Tracker</span>
                    </div>
                    
                    <div className="grid grid-cols-5 gap-1 text-[10px] pt-1">
                      {timelineStages.map((stg, sIdx) => {
                        const isDone = stg.status === 'completed';
                        const isHold = stg.status === 'hold' || stg.status === 'blocked';
                        const isInProg = stg.status === 'in_progress';
                        return (
                          <div key={stg.id} className="text-center">
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center font-bold mx-auto mb-1 text-[11px] transition ${
                              isDone ? 'bg-emerald-600 text-white' :
                              isHold ? 'bg-rose-500 text-white' :
                              isInProg ? 'bg-amber-500 text-white animate-pulse' :
                              'bg-slate-200 text-slate-500'
                            }`}>
                              {isDone ? '✓' : isHold ? '!' : sIdx + 1}
                            </div>
                            <span className="font-semibold text-slate-700 block truncate" title={stg.title}>
                              {stg.title.split(' ')[0]}
                            </span>
                            <span className="text-[9px] text-slate-400 block truncate">{stg.dept}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-xs">
                      <span className="text-slate-500">Current Status:</span>
                      <span className={`font-bold px-2 py-0.5 rounded-full text-[11px] ${
                        selectedBooking.status === 'Payment Hold' ? 'bg-rose-100 text-rose-800' :
                        selectedBooking.status === 'Delivered' ? 'bg-emerald-100 text-emerald-800' :
                        'bg-emerald-50 text-[#14283F]'
                      }`}>
                        {selectedBooking.status}
                      </span>
                    </div>

                    {/* Direct Verify Action for Accounts */}
                    {(() => {
                      const isFinance = (currentUser?.department || '').toLowerCase() === 'finance' ||
                                        (currentUser?.department || '').toLowerCase() === 'accounts' ||
                                        ['Accounts Manager', 'Accountant', 'Junior Accountant'].includes(currentUser?.role);
                      const isPendingClearance = selectedBooking.status === 'Booked' || selectedBooking.status === 'Payment Hold';
                      if (!isFinance || !isPendingClearance) return null;

                      // Match corresponding payment verification task
                      const linkedTask = tasks.find(t => 
                        (selectedBooking.linkedTaskIds && selectedBooking.linkedTaskIds.includes(t.id)) ||
                        t.sourceBookingId === selectedBooking.id || 
                        t.bookingId === selectedBooking.id ||
                        (t.taskType === 'Payment verification' && (t.partyName === selectedBooking.dealerName || t.dealerName === selectedBooking.dealerName))
                      );

                      return (
                        <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                          <div>
                            <p className="font-bold text-emerald-900 text-xs">Action Required: Verify Advance Payment</p>
                            <p className="text-[10px] text-emerald-700">Check payment and clear or place on hold</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const taskToOpen = linkedTask || {
                                id: `temp_pay_${selectedBooking.id}`,
                                taskType: 'Payment verification',
                                title: `Verify payment token - ${selectedBooking.dealerName}`,
                                partyName: selectedBooking.dealerName,
                                dealerName: selectedBooking.dealerName,
                                bookingId: selectedBooking.id,
                                sourceBookingId: selectedBooking.id,
                                reference: selectedBooking.dealerCode || selectedBooking.id?.slice(-6).toUpperCase(),
                                salespersonName: selectedBooking.assignedTo || 'Sales Desk',
                                taskDate: todayStr,
                                date: todayStr,
                                requiredBy: selectedBooking.requiredBy,
                                deadlineDate: selectedBooking.requiredBy,
                                paymentStatus: selectedBooking.paymentStatus || 'Pending Token',
                                accountsClearance: selectedBooking.accountsClearance || 'Pending Token',
                                holdReason: selectedBooking.holdReason || '',
                                department: 'finance',
                                departmentId: 'finance'
                              };
                              onOpenTaskDetails && onOpenTaskDetails(taskToOpen);
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-[#14283F] hover:bg-[#1D3854] active:bg-[#032214] text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Verify Payment</span>
                          </button>
                        </div>
                      );
                    })()}

                    {/* Direct Warehouse Picking Action for Warehouse */}
                    {(() => {
                      const isWarehouse = (currentUser?.department || '').toLowerCase() === 'warehouse' ||
                                          (currentUser?.department || '').toLowerCase() === 'operations' ||
                                          ['Warehouse In-charge', 'Warehouse Supervisor', 'Warehouse Executive', 'Loading Staff'].includes(currentUser?.role);
                      if (!isWarehouse) return null;

                      // Match corresponding picking task
                      const linkedPickingTask = tasks.find(t => 
                        (selectedBooking.linkedTaskIds && selectedBooking.linkedTaskIds.includes(t.id)) ||
                        t.sourceBookingId === selectedBooking.id || 
                        t.bookingId === selectedBooking.id ||
                        ((t.title || '').toLowerCase().includes('picking') && (t.dealerName === selectedBooking.dealerName || (t.title || '').includes(selectedBooking.dealerName)))
                      );

                      const isAccountsCleared = selectedBooking.status === 'Accounts Cleared' || selectedBooking.paymentStatus === 'Verified';

                      return (
                        <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between bg-emerald-50/70 p-3 rounded-xl border border-emerald-200">
                          <div>
                            <p className="font-bold text-emerald-900 text-xs">Warehouse Picking & Staging</p>
                            <p className="text-[10px] text-emerald-700">
                              {isAccountsCleared ? 'Payment cleared - Ready for picking' : 'Awaiting payment confirmation before picking'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const taskToOpen = linkedPickingTask || {
                                id: `temp_pick_${selectedBooking.id}`,
                                taskType: 'Warehouse Picking',
                                title: `[Warehouse Picking] ${selectedBooking.dealerName} - ${selectedBooking.totalQuantity || 1} Doors`,
                                partyName: selectedBooking.dealerName,
                                dealerName: selectedBooking.dealerName,
                                bookingId: selectedBooking.id,
                                sourceBookingId: selectedBooking.id,
                                reference: selectedBooking.dealerCode || selectedBooking.id?.slice(-6).toUpperCase(),
                                taskDate: todayStr,
                                date: todayStr,
                                requiredBy: selectedBooking.requiredBy,
                                deadlineDate: selectedBooking.requiredBy,
                                department: 'warehouse',
                                departmentId: 'warehouse',
                                status: isAccountsCleared ? 'Pending' : 'Blocked',
                                blockerReason: isAccountsCleared ? '' : 'Payment confirmation pending from Accounts'
                              };
                              onOpenTaskDetails && onOpenTaskDetails(taskToOpen);
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-[#14283F] hover:bg-[#1D3854] active:bg-[#032214] text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{linkedPickingTask ? 'Open Picking Task' : 'Start Picking'}</span>
                          </button>
                        </div>
                      );
                    })()}

                    {/* Direct Transportation Dispatch Action for Transport */}
                    {(() => {
                      const isTransport = (currentUser?.department || '').toLowerCase() === 'transportation' ||
                                          (currentUser?.department || '').toLowerCase() === 'transport' ||
                                          ['Transport Manager', 'Transport Coordinator', 'Driver', 'Delivery Partner'].includes(currentUser?.role);
                      if (!isTransport) return null;

                      const isDriverRole = ['Driver', 'Delivery Partner'].includes(currentUser?.role);
                      const isTransportLead = ['Transport Manager', 'Transport Coordinator', 'Executive Director', 'Director Operations'].includes(currentUser?.role);

                      // Match corresponding dispatch route task
                      const linkedDispatchTask = tasks.find(t => 
                        (selectedBooking.linkedTaskIds && selectedBooking.linkedTaskIds.includes(t.id)) ||
                        t.id === `temp_trans_${selectedBooking.id}` ||
                        t.sourceBookingId === selectedBooking.id || 
                        t.bookingId === selectedBooking.id ||
                        ((t.title || '').toLowerCase().includes('dispatch') && (t.dealerName === selectedBooking.dealerName || (t.title || '').includes(selectedBooking.dealerName)))
                      );

                      const isWarehousePicked = selectedBooking.status === 'Picked' || selectedBooking.status === 'Dispatched' || selectedBooking.status === 'Completed';

                      // Check if already dispatched / driver assigned on booking or task
                      const assignedDriverName = linkedDispatchTask?.driverName || selectedBooking.driverName || (linkedDispatchTask?.assignedToName && linkedDispatchTask?.assignedToName !== 'Transport Manager' ? linkedDispatchTask.assignedToName : null);
                      const assignedVehicle = linkedDispatchTask?.vehicleNumber || selectedBooking.vehicleNumber;
                      const isAlreadyDispatched = selectedBooking.status === 'Dispatched' || selectedBooking.status === 'Delivered' || linkedDispatchTask?.isDispatched || Boolean(assignedDriverName);

                      // Task object for modal
                      const taskToOpen = linkedDispatchTask || {
                        id: `temp_trans_${selectedBooking.id}`,
                        taskType: isDriverRole ? 'Transit Delivery' : 'Dispatch Route',
                        title: `[Dispatch Route] ${selectedBooking.dealerName} - ${selectedBooking.totalQuantity || 1} Doors`,
                        partyName: selectedBooking.dealerName,
                        dealerName: selectedBooking.dealerName,
                        bookingId: selectedBooking.id,
                        sourceBookingId: selectedBooking.id,
                        reference: selectedBooking.dealerCode || selectedBooking.id?.slice(-6).toUpperCase(),
                        taskDate: selectedBooking.dispatchDate || todayStr,
                        date: selectedBooking.dispatchDate || todayStr,
                        requiredBy: selectedBooking.requiredBy,
                        deadlineDate: selectedBooking.requiredBy,
                        department: 'transportation',
                        departmentId: 'transportation',
                        status: isAlreadyDispatched ? 'In Progress' : (isWarehousePicked ? 'In Progress' : 'Blocked'),
                        assignedTo: selectedBooking.assignedDriverId || selectedBooking.driverId || currentUser?.id,
                        assignedToId: selectedBooking.assignedDriverId || selectedBooking.driverId || currentUser?.id,
                        driverId: selectedBooking.assignedDriverId || selectedBooking.driverId || '',
                        assignedDriverId: selectedBooking.assignedDriverId || selectedBooking.driverId || '',
                        driverName: selectedBooking.driverName || '',
                        vehicleNumber: selectedBooking.vehicleNumber || 'KL-55-B-9021',
                        departureWindow: selectedBooking.departureWindow || '6:00 PM Shift',
                        region: selectedBooking.region || 'Kerala North',
                        deliveryRegion: selectedBooking.region || 'Kerala North',
                        customDispatchDate: selectedBooking.dispatchDate || todayStr,
                        blockerReason: isWarehousePicked ? '' : 'Warehouse picking pending'
                      };

                      const isTrSubmitted = linkedDispatchTask?.status === 'Pending Review' || linkedDispatchTask?.status === 'Waiting for Sign-Off' || linkedDispatchTask?.status === 'Completed' || linkedDispatchTask?.isDeliveryCompleted;
                      const isDelivered = selectedBooking.status === 'Delivered' || (linkedDispatchTask && (linkedDispatchTask.status === 'Completed' || linkedDispatchTask.approvalStatus === 'approved'));

                      return (
                        <div className="mt-3 pt-3 border-t border-slate-200 bg-blue-50/70 p-3.5 rounded-xl border border-blue-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold text-blue-900 text-xs">Transportation Dispatch & POD</p>
                              <p className="text-[10px] text-blue-700">
                                {isDelivered
                                  ? 'Delivery completed and signed off.'
                                  : isTrSubmitted
                                  ? 'Driver marked delivered · Submitted for coordinator sign-off'
                                  : isAlreadyDispatched 
                                  ? `Driver: ${assignedDriverName || 'Assigned'} · Vehicle: ${assignedVehicle || 'Assigned'}`
                                  : isWarehousePicked ? 'Warehouse doors picked & staged - Ready to load & dispatch' : 'Waiting for Warehouse doors picking & staging'}
                              </p>
                            </div>
                            
                            {/* Action Button: Drivers execute delivery and capture POD; Coordinators assign/edit */}
                            {isDriverRole ? (
                              <button
                                type="button"
                                onClick={() => onOpenTaskDetails && onOpenTaskDetails(taskToOpen)}
                                className={`px-3.5 py-1.5 rounded-xl text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0 ${
                                  isTrSubmitted || isDelivered ? 'bg-emerald-800 hover:bg-emerald-700' : 'bg-[#14283F] hover:bg-[#1D3854]'
                                }`}
                              >
                                <Camera className="w-3.5 h-3.5 text-emerald-300" />
                                <span>{isDelivered ? 'View Delivery Proof' : isTrSubmitted ? 'Delivered (Awaiting Sign-Off)' : 'Execute Delivery & Upload POD'}</span>
                              </button>
                            ) : isTransportLead ? (
                              <button
                                type="button"
                                onClick={() => onOpenTaskDetails && onOpenTaskDetails(taskToOpen)}
                                className="px-3.5 py-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                              >
                                <Truck className="w-3.5 h-3.5 text-blue-300" />
                                <span>{isAlreadyDispatched ? 'Edit / View Driver Assignment' : linkedDispatchTask ? 'Execute Dispatch Route' : 'Assign Driver & Vehicle'}</span>
                              </button>
                            ) : null}
                          </div>
                          {isAlreadyDispatched && (
                            <div className="bg-white/80 p-2 rounded-lg border border-blue-100 flex items-center justify-between text-[11px]">
                              <span className="text-slate-600">
                                Assigned Driver: <strong className="text-slate-900">{assignedDriverName || 'Fleet Driver'}</strong> ({assignedVehicle || 'KL-55-B-9021'})
                              </span>
                              <span className={`font-bold px-2 py-0.5 rounded-md border ${
                                isDelivered 
                                  ? 'text-emerald-800 bg-emerald-100 border-emerald-300' 
                                  : isTrSubmitted 
                                  ? 'text-amber-800 bg-amber-100 border-amber-300' 
                                  : 'text-emerald-700 bg-emerald-50 border-emerald-200'
                              }`}>
                                {isDelivered ? 'Delivered' : isTrSubmitted ? 'Delivered · In Review' : 'Dispatched'}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              <div>
                <p className="font-bold text-slate-800 mb-2">Customer & Delivery Details</p>
                <dl className="grid grid-cols-1 gap-3 rounded-xl border border-blue-100 bg-blue-50/40 p-4 sm:grid-cols-2">
                  <div><dt className="text-[11px] text-slate-500">Customer name</dt><dd className="mt-1 break-words font-semibold text-slate-900">{selectedBooking.customerName || 'Not recorded'}</dd></div>
                  <div><dt className="text-[11px] text-slate-500">Phone number</dt><dd className="mt-1 break-words font-semibold text-slate-900">{selectedBooking.sitePhone || 'Not recorded'}</dd></div>
                  <div><dt className="text-[11px] text-slate-500">Customer address</dt><dd className="mt-1 whitespace-pre-wrap break-words font-semibold text-slate-900">{selectedBooking.siteAddressDetail || 'Not recorded'}</dd></div>
                  <div><dt className="text-[11px] text-slate-500">PIN code</dt><dd className="mt-1 font-semibold text-slate-900">{selectedBooking.sitePincode || 'Not recorded'}</dd></div>
                </dl>
              </div>

              {/* Doors List */}
              <div>
                <p className="font-bold text-slate-800 mb-2">Booked Door Models & Specifications</p>
                <div className="space-y-2">
                  {(selectedBooking.lines || []).map((l, i) => {
                    const isRH = String(l.hand || '').toUpperCase() === 'RH';
                    const rawSize = String(l.size || l.sizeVariant || '');
                    const parts = rawSize.split(/[*xX]/);
                    const hw = parts.length >= 2 ? `${parts[0]} × ${parts[1]}` : rawSize || 'Not recorded';
                    const spec = parts.length > 2 ? parts.slice(2).join(' × ') : '';
                    return (
                      <div key={i} className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3.5 shadow-2xs">
                        <div className="w-12 h-16 shrink-0 rounded bg-[#0F2744] relative flex items-center justify-center border border-slate-300">
                          <div className="w-8 h-12 border border-white/20 rounded-xs" />
                          <span className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-amber-400 ${isRH ? 'left-1.5' : 'right-1.5'}`} />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-slate-900">{l.model || 'Door'}</span>
                            <span className="font-bold text-blue-600">× {l.quantity ?? 1}</span>
                          </div>
                          <div className="grid grid-cols-[90px_1fr] gap-y-0.5 text-[11px]">
                            <span className="text-slate-400">Height × width</span>
                            <span className="text-slate-800 font-medium">{hw}</span>
                            {spec && (
                              <>
                                <span className="text-slate-400">Spec</span>
                                <span className="text-slate-800 font-medium">{spec}</span>
                              </>
                            )}
                            <span className="text-slate-400">Hand</span>
                            <span className="text-slate-800 font-medium">{isRH ? 'Right (RH)' : 'Left (LH)'}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Status Audit History */}
              {selectedBooking.statusHistory && (
                <div>
                  <p className="font-bold text-slate-800 mb-2">Status Audit Trail</p>
                  <div className="space-y-2">
                    {selectedBooking.statusHistory.map((sh, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-[11px] space-y-0.5">
                        <div className="flex justify-between font-semibold text-slate-800">
                          <span>{sh.status}</span>
                          <span className="text-slate-400 font-normal">{sh.timestamp?.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                        <p className="text-slate-500">By {sh.performedBy} ({sh.performedByRole || 'Staff'})</p>
                        {sh.notes && <p className="text-slate-600 italic mt-0.5">"{sh.notes}"</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

            <div className="p-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedBooking(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Booking Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">New Dealer Door Booking</h3>
                <p className="text-xs text-slate-500">Auto-generates task chain for Accounts, Warehouse and Transport</p>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBooking} className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Dealer select */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Dealer (Your Scope) *</label>
                <select
                  value={selectedDealerId}
                  onChange={(e) => setSelectedDealerId(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50 font-medium text-slate-800"
                >
                  {scopedDealers.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.region})</option>
                  ))}
                </select>
              </div>

              {/* Booking & Required By Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Booking Date</label>
                  <input
                    type="date"
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Required-By Date *</label>
                  <input
                    type="date"
                    required
                    value={requiredByDate}
                    onChange={(e) => setRequiredByDate(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
              </div>

              {/* Multi-Door Line Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Door Line Items ({doorLines.length})</span>
                  </label>
                  <button
                    type="button"
                    onClick={addDoorLine}
                    className="text-xs text-emerald-700 font-semibold hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Model</span>
                  </button>
                </div>

                {doorLines.map((line, idx) => {
                  const variants = getDynamicModelVariants(line.model);
                  const selectedVariant = variants.find(v => v.size === line.size);
                  const isDiscontinued = selectedVariant?.status === 'STOP';

                  return (
                    <div key={line.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 relative">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[11px] text-slate-700">Door #{idx + 1}</span>
                          {isDiscontinued ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Discontinued Variant
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Production Active
                            </span>
                          )}
                        </div>
                        {doorLines.length > 1 && (
                          <button type="button" onClick={() => removeDoorLine(line.id)} className="text-rose-500 hover:text-rose-700">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Row 1: Model & Quantity */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="sm:col-span-2">
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">STARK Door Model</span>
                          <select
                            value={line.model}
                            onChange={(e) => updateDoorLine(line.id, 'model', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs font-semibold text-slate-800"
                          >
                            {Array.from(new Set(activeCatalog.map(d => d.category || 'Standard Series'))).map(cat => (
                              <optgroup key={cat} label={cat}>
                                {activeCatalog.filter(d => (d.category || 'Standard Series') === cat).map(item => (
                                  <option key={item.model} value={item.model}>
                                    {item.model}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">Door Hand</span>
                          <select
                            value={line.hand || 'LH'}
                            onChange={(e) => updateDoorLine(line.id, 'hand', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs font-semibold text-slate-800"
                          >
                            <option value="LH">LH (Left Hand)</option>
                            <option value="RH">RH (Right Hand)</option>
                          </select>
                        </div>

                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">Quantity (Doors)</span>
                          <input
                            type="number"
                            min="1"
                            value={line.quantity}
                            onChange={(e) => updateDoorLine(line.id, 'quantity', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs text-center font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">Handle</span>
                          <select
                            value={line.handle || ''}
                            onChange={(e) => updateDoorLine(line.id, 'handle', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs"
                          >
                            <option value="">Select Handle</option>
                            {doorHandles.map(h => (
                              <option key={h.id} value={h.name}>{h.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Row 2: Available Size & Specification for this Model */}
                      <div>
                        <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                          Size & Category Specification (Filtered for {line.model})
                        </span>
                        <select
                          value={line.size}
                          onChange={(e) => updateDoorLine(line.id, 'size', e.target.value)}
                          className={`w-full border rounded-lg p-2 bg-white text-xs font-medium ${
                            isDiscontinued ? 'border-rose-300 text-rose-900 bg-rose-50/50' : 'border-slate-200 text-slate-800'
                          }`}
                        >
                          {variants.map(v => (
                            <option key={v.size} value={v.size}>
                              {v.size}{v.status === 'STOP' ? ' — [STOP / DISCONTINUED]' : ''}
                            </option>
                          ))}
                        </select>
                        {isDiscontinued && (
                          <p className="text-[10px] text-rose-600 mt-1">
                            Warning: Factory marked this size as STOP. Check with factory operations before taking dealer advance.
                          </p>
                        )}
                      </div>

                      {/* Row 3: Category & Other Product */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">Category</span>
                          <select
                            value={line.category || 'Standard'}
                            onChange={(e) => updateDoorLine(line.id, 'category', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs"
                          >
                            {['Standard', 'Premium', 'Double Door', 'Fire Rated', 'Acoustic', 'Eco', 'Custom', 'Other Product'].map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <span className="text-[10px] font-semibold text-slate-500 block mb-1">Other Product</span>
                          <select
                            value={line.otherProductType || ''}
                            onChange={(e) => updateDoorLine(line.id, 'otherProductType', e.target.value)}
                            className="w-full border border-slate-200 rounded-lg p-2 bg-white text-xs"
                          >
                            <option value="">None</option>
                            <option value="Hawai">Hawai</option>
                            <option value="Second Hand">Second Hand</option>
                          </select>
                        </div>

                      </div>

                    </div>
                  );
                })}
              </div>

              {/* Customer Name, Address, Phone Number, Pincode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer Name</label>
                  <input
                    type="text"
                    placeholder="Customer full name..."
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    placeholder="House / Building / Street..."
                    value={siteAddressDetail}
                    onChange={(e) => setSiteAddressDetail(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="Contact phone..."
                    value={sitePhone}
                    onChange={(e) => setSitePhone(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pincode</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit pincode"
                    value={sitePincode}
                    onChange={(e) => setSitePincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full border border-slate-200 rounded-xl p-2.5 bg-slate-50"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white font-semibold"
                >
                  {isSubmitting ? 'Queueing Order...' : 'Confirm Door Booking'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Delete Booking Reason Modal */}
      {deleteTargetBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Delete Booking</h3>
                <p className="text-[11px] text-slate-500">
                  {deleteTargetBooking.dealerName} · ID: {deleteTargetBooking.id?.slice(0, 8)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTargetBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!deleteReason.trim()) return;
                setIsDeletingBooking(true);
                try {
                  await deleteDoc(doc(db, 'dealerBookings', deleteTargetBooking.id));
                  setDeleteTargetBooking(null);
                  setDeleteReason('');
                } finally {
                  setIsDeletingBooking(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Reason for deletion *
                </label>
                <textarea
                  rows={3}
                  required
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Enter reason before deleting this booking..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isDeletingBooking || !deleteReason.trim()}
                  className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50"
                >
                  {isDeletingBooking ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTargetBooking(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Result Modal */}
      {importResultModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-slate-200 text-center">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center mx-auto ${
              importResultModal.type === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
            }`}>
              {importResultModal.type === 'success' ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <AlertCircle className="w-6 h-6" />
              )}
            </div>
            <div className="space-y-1">
              <h3 className={`font-bold text-sm ${
                importResultModal.type === 'success' ? 'text-emerald-700' : 'text-rose-700'
              }`}>
                {importResultModal.type === 'success' ? 'Import Successful' : 'Import Failed'}
              </h3>
              <p className="text-xs text-slate-600">{importResultModal.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setImportResultModal(null)}
              className="w-full py-2 rounded-xl bg-[#14283F] text-white text-xs font-bold hover:bg-[#1D3854]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {drawerBooking && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-2xs" onClick={() => setDrawerBooking(null)}>
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="p-5 pb-4 border-b border-slate-100 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-lg leading-tight">{drawerBooking.dealerName}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Booking {drawerBooking.id?.slice(0, 8)}</p>
                </div>
                <button onClick={() => setDrawerBooking(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Dynamic workflow progress bar */}
              {(() => {
                const timelineStages = deriveBookingTimeline(drawerBooking, tasks);
                return (
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    {timelineStages.map((stg) => {
                      const isDone = stg.status === 'completed';
                      const isHold = stg.status === 'hold' || stg.status === 'blocked';
                      const isInProg = stg.status === 'in_progress';
                      return (
                        <div key={stg.id} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              isDone
                                ? 'bg-blue-600'
                                : isHold
                                ? 'bg-rose-500'
                                : isInProg
                                ? 'bg-amber-500 animate-pulse'
                                : 'bg-slate-200'
                            }`}
                          />
                          <p
                            title={stg.title}
                            className={`text-[10px] truncate ${
                              isDone || isInProg
                                ? 'text-slate-900 font-semibold'
                                : isHold
                                ? 'text-rose-600 font-semibold'
                                : 'text-slate-400 font-medium'
                            }`}
                          >
                            {stg.title.split(' ')[0]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {drawerBooking.requiredByDate && (
                <p className="text-xs text-slate-500">
                  Delivery due <span className="font-semibold text-amber-600">{drawerBooking.requiredByDate}</span>
                </p>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Doors */}
              <div className="space-y-2.5">
                <p className="font-semibold text-slate-700">
                  {drawerBooking.totalQuantity ?? drawerBooking.quantity ?? 1} door{(drawerBooking.totalQuantity ?? drawerBooking.quantity ?? 1) === 1 ? '' : 's'}
                </p>
                {(Array.isArray(drawerBooking.lines) && drawerBooking.lines.length > 0 ? drawerBooking.lines : [{
                  model: drawerBooking.doorModel || 'SRK 001',
                  size: drawerBooking.size || '',
                  hand: drawerBooking.hand || 'LH',
                  quantity: drawerBooking.totalQuantity ?? drawerBooking.quantity ?? 1
                }]).map((line, idx) => {
                  const isRH = String(line.hand || '').toUpperCase() === 'RH';
                  const rawSize = String(line.size || '');
                  const parts = rawSize.split(/[*xX]/);
                  const hw = parts.length >= 2 ? `${parts[0]} × ${parts[1]}` : rawSize || '—';
                  const spec = parts.length > 2 ? parts.slice(2).join(' × ') : '';
                  return (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center gap-3.5 shadow-2xs">
                      <div className="w-12 h-16 shrink-0 rounded bg-[#0F2744] relative flex items-center justify-center border border-slate-300">
                        <div className="w-8 h-12 border border-white/20 rounded-xs" />
                        <span className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-amber-400 ${isRH ? 'left-1.5' : 'right-1.5'}`} />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-slate-900">{line.model || 'Door'}</span>
                          <span className="font-bold text-blue-600">× {line.quantity ?? 1}</span>
                        </div>
                        <div className="grid grid-cols-[90px_1fr] gap-y-0.5 text-[11px]">
                          <span className="text-slate-400">Height × width</span>
                          <span className="text-slate-800 font-medium">{hw}</span>
                          {spec && (
                            <>
                              <span className="text-slate-400">Spec</span>
                              <span className="text-slate-800 font-medium">{spec}</span>
                            </>
                          )}
                          <span className="text-slate-400">Hand</span>
                          <span className="text-slate-800 font-medium">{isRH ? 'Right (RH)' : 'Left (LH)'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Deliver to */}
              <div className="space-y-2 pt-1">
                <p className="font-semibold text-slate-800">Deliver to</p>
                <div className="space-y-1.5 text-xs text-slate-700">
                  <p className="font-medium">{drawerBooking.customerName || 'Customer name not recorded'}</p>
                  <p className="text-slate-500">{drawerBooking.customerPhone || drawerBooking.phone || 'Phone not recorded'}</p>
                  <p className="text-slate-600 leading-relaxed">
                    {[drawerBooking.deliveryAddress || drawerBooking.area, drawerBooking.pincode || drawerBooking.pinCode].filter(Boolean).join(', ') || 'Address not recorded'}
                  </p>
                </div>
              </div>

              {/* History */}
              <div className="space-y-2 pt-1">
                <p className="font-semibold text-slate-800">History</p>
                <div className="flex items-start gap-2.5 text-xs">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                    <Check className="w-3 h-3" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{drawerBooking.status || 'Booked'}</p>
                    <p className="text-[11px] text-slate-500">
                      {drawerBooking.createdByName || 'Sales Coordinator'}{drawerBooking.bookingDate ? `, ${drawerBooking.bookingDate}` : ''}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 bg-white">
              <BookingEditRequestSection
                booking={drawerBooking}
                currentUser={currentUser}
                onEditBooking={(b) => {
                  setDrawerBooking(null);
                  handleOpenEditBookingModal(b);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {showTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#14283F]">Sample Import Template</h3>
                <p className="text-xs text-slate-500">Supported columns for Excel / CSV / SalesQuotations (.xls) import</p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#14283F] text-white">
                    <th className="px-3 py-2.5 font-semibold">SL NO</th>
                    <th className="px-3 py-2.5 font-semibold">PRODUCT NAME</th>
                    <th className="px-3 py-2.5 font-semibold">LH/RH</th>
                    <th className="px-3 py-2.5 font-semibold">QTY</th>
                    <th className="px-3 py-2.5 font-semibold">ADDRESS</th>
                    <th className="px-3 py-2.5 font-semibold">PINCODE</th>
                    <th className="px-3 py-2.5 font-semibold">DEALER NAME</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-3 py-2.5">1</td>
                    <td className="px-3 py-2.5 font-medium">SRK 77 2050*1080*70*6&quot; LH</td>
                    <td className="px-3 py-2.5">LH</td>
                    <td className="px-3 py-2.5">2</td>
                    <td className="px-3 py-2.5">16/289/A Areekode, Vazhakkad Road, Malappuram</td>
                    <td className="px-3 py-2.5">673640</td>
                    <td className="px-3 py-2.5 font-semibold">D STORE</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadTemplate();
                  setShowTemplateModal(false);
                }}
                className="rounded-xl bg-[#14283F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D3854] cursor-pointer"
              >
                Download Excel Template
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

