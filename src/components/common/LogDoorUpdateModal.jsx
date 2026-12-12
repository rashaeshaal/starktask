import React, { useState } from 'react';
import { X, Truck, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function LogDoorUpdateModal({
  isOpen,
  onClose,
  onSave,
  currentUser
}) {
  const [status, setStatus] = useState('loaded');
  const [doors, setDoors] = useState('');
  const [title, setTitle] = useState('');
  const [ref, setRef] = useState('');
  const [dealerName, setDealerName] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const doorCount = Number(doors);
    if (!doorCount || doorCount <= 0) {
      setError('Please enter a valid number of doors.');
      return;
    }
    if (!dealerName.trim()) {
      setError('Dealer name is required.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(
        {
          status,
          doors: doorCount,
          title: title.trim() || 'Steel Door',
          ref: ref.trim(),
          dealerName: dealerName.trim(),
          vehicle: vehicle.trim()
        },
        currentUser
      );
      setDoors('');
      setTitle('');
      setRef('');
      setDealerName('');
      setVehicle('');
      onClose();
    } catch (err) {
      console.error('Failed to log door update:', err);
      setError(err.message || 'Failed to save door update.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#14283F] flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Log door update</h2>
              <p className="text-xs text-slate-500">Record today's door movement</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-slate-800 focus:outline-none focus:border-[#14283F]"
              >
                <option value="booked">Booked</option>
                <option value="loaded">Loaded</option>
                <option value="dispatched">On the way</option>
                <option value="delivered">Delivered</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Doors *</label>
              <input
                type="number"
                min="1"
                placeholder="e.g. 12"
                value={doors}
                onChange={(e) => setDoors(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Dealer *</label>
            <input
              type="text"
              placeholder="e.g. Nair Traders"
              value={dealerName}
              onChange={(e) => setDealerName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Door type</label>
              <input
                type="text"
                placeholder="e.g. SRK 001"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Reference</label>
              <input
                type="text"
                placeholder="e.g. ORD-104"
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Vehicle</label>
            <input
              type="text"
              placeholder="e.g. KL 07 AB 1234"
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-[#14283F]"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-[#14283F] hover:bg-[#1D3854] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>{isSaving ? 'Saving...' : 'Save update'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
