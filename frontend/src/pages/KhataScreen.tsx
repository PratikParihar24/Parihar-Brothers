import React, { useState, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  BookOpen,
  Plus,
  Search,
  Calendar,
  Camera,
  ImagePlus,
  Trash2,
  X,
  Phone,
  IndianRupee,
  Loader2,
  MoreVertical,
  Share2,
  Banknote,
  History,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { db, type DbKhataCustomer, type DbKhataEntry } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuButton, NeuInput, NeuSurface } from '../components/neu';
import { useToast } from '../context/ToastContext';
import {
  createKhataCustomer,
  saveKhataEntry,
  deleteKhataCustomer,
  calculateCustomerDue,
  getKhataLogs,
  type KhataActivityLog,
} from '../services/khataService';
import { uploadKhataPhoto } from '../services/cloudinaryService';
import { formatLocalDate } from '../services/dailyBusinessService';
import { formatNumberClean } from '../services/billingService';

export const KhataScreen: React.FC = () => {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');

  // Add Customer Modal
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);

  // Per-card selected date (defaults to today)
  const todayStr = formatLocalDate(new Date());
  const [cardDates, setCardDates] = useState<Record<string, string>>({});
  const [openMenuCustomerId, setOpenMenuCustomerId] = useState<string | null>(null);
  const [quickPayCustomer, setQuickPayCustomer] = useState<DbKhataCustomer | null>(null);
  const [quickPayAmount, setQuickPayAmount] = useState('');
  const [logModalCustomer, setLogModalCustomer] = useState<DbKhataCustomer | null>(null);
  const [customerLogs, setCustomerLogs] = useState<KhataActivityLog[]>([]);

  React.useEffect(() => {
    if (!openMenuCustomerId) return;
    const handleOutsideClick = () => setOpenMenuCustomerId(null);
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [openMenuCustomerId]);

  // Date-wise Entry Modal
  const [activeModal, setActiveModal] = useState<{
    customer: DbKhataCustomer;
    date: string;
    existingEntry?: DbKhataEntry;
  } | null>(null);

  const [billAmount, setBillAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isSavingEntry, setIsSavingEntry] = useState(false);
  const [zoomedPhoto, setZoomedPhoto] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Sync from backend on mount
  useQuery({
    queryKey: ['khata-sync'],
    queryFn: async () => {
      try {
        const custRes = await apiClient<{ results?: any[] } | any[]>('/khata-customers/');
        const custItems = Array.isArray(custRes) ? custRes : custRes.results || [];
        if (custItems.length > 0) {
          await db.transaction('rw', db.khataCustomers, async () => {
            for (const c of custItems) {
              await db.khataCustomers.put({
                id: c.id,
                name: c.name,
                phone: c.phone || '',
                notes: c.notes || '',
                is_active: c.is_active ?? true,
                created_at: c.created_at || new Date().toISOString(),
                updated_at: c.updated_at || new Date().toISOString(),
              });
            }
          });
        }

        const entryRes = await apiClient<{ results?: any[] } | any[]>('/khata-entries/');
        const entryItems = Array.isArray(entryRes) ? entryRes : entryRes.results || [];
        if (entryItems.length > 0) {
          await db.transaction('rw', db.khataEntries, async () => {
            for (const e of entryItems) {
              await db.khataEntries.put({
                id: e.id,
                customer: e.customer,
                date: e.date,
                bill_amount: e.bill_amount?.toString() || '0.00',
                paid_amount: e.paid_amount?.toString() || '0.00',
                notes: e.notes || '',
                photo_urls: e.photo_urls || [],
                created_at: e.created_at || new Date().toISOString(),
                updated_at: e.updated_at || new Date().toISOString(),
              });
            }
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    staleTime: 1000 * 60 * 10, // 10 minutes
  });

  const customers = useLiveQuery(
    () => db.khataCustomers.filter((c) => c.is_active).sortBy('name'),
    []
  );

  const allEntries = useLiveQuery(() => db.khataEntries.toArray(), []);

  const entriesByCustomer = useMemo(() => {
    const map: Record<string, DbKhataEntry[]> = {};
    (allEntries || []).forEach((e) => {
      if (!map[e.customer]) map[e.customer] = [];
      map[e.customer].push(e);
    });
    return map;
  }, [allEntries]);

  const filteredCustomers = useMemo(() => {
    if (!customers) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q))
    );
  }, [customers, searchQuery]);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast('Customer name is required');
      return;
    }
    setIsSavingCustomer(true);
    try {
      await createKhataCustomer({ name: newName, phone: newPhone });
      showToast(`Added ${newName.trim()}`);
      setNewName('');
      setNewPhone('');
      setIsAddCustomerOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to add customer');
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const openDateModal = (customer: DbKhataCustomer, date: string) => {
    const custEntries = entriesByCustomer[customer.id] || [];
    const existing = custEntries.find((e) => e.date === date);
    setBillAmount(existing ? existing.bill_amount : '');
    setPaidAmount(existing ? existing.paid_amount : '');
    setEntryNotes(existing?.notes || '');
    setPhotoUrls(existing?.photo_urls || []);
    setActiveModal({ customer, date, existingEntry: existing });
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingPhoto(true);
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const res = await uploadKhataPhoto(file);
        uploaded.push(res.url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded]);
      showToast(`Added ${uploaded.length} compressed photo(s)`);
    } catch (err: any) {
      showToast(err.message || 'Failed to process photo');
    } finally {
      setIsUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModal) return;
    setIsSavingEntry(true);
    try {
      await saveKhataEntry({
        id: activeModal.existingEntry?.id,
        customer: activeModal.customer.id,
        date: activeModal.date,
        bill_amount: billAmount || '0',
        paid_amount: paidAmount || '0',
        notes: entryNotes,
        photo_urls: photoUrls,
      });
      showToast('Khata entry saved!');
      setActiveModal(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to save entry');
    } finally {
      setIsSavingEntry(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pb-8 max-w-lg md:max-w-6xl mx-auto w-full px-4 md:px-8 animate-fade-in">
      <AppHeader
        title="Customer Khata"
        subtitle="Date-wise due ledger, bill records & compressed photo receipts"
      />

      {/* Top Search & Add Customer */}
      <div className="flex items-center gap-2 mt-2 mb-4 md:mt-4">
        <div className="flex-1">
          <NeuInput
            radius="full"
            icon={<Search size={16} />}
            placeholder="Search customer by name or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <NeuButton
          variant="primary"
          radius="full"
          className="px-3.5 py-2.5 text-xs md:text-sm font-bold flex items-center gap-1.5 shrink-0 shadow-md"
          onClick={() => setIsAddCustomerOpen(true)}
        >
          <Plus size={16} />
          <span className="hidden sm:inline">Add Customer</span>
          <span className="sm:hidden">Add</span>
        </NeuButton>
      </div>

      {/* Customer Cards Grid */}
      {filteredCustomers.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
          <NeuSurface
            variant="raised"
            radius="lg"
            className="p-8 max-w-sm flex flex-col items-center gap-3 w-full"
          >
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-[var(--text-secondary)]"
              style={{
                backgroundColor: 'var(--surface-base)',
                boxShadow: 'var(--shadow-pressed)',
              }}
            >
              <BookOpen size={24} />
            </div>
            <h3 className="text-xs font-bold text-[var(--text-hero)]">
              No Khata Customers Yet
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Add your regular credit customers to track their date-wise bills, dues, and photos.
            </p>
            <NeuButton
              variant="primary"
              radius="md"
              className="px-4 py-2 text-xs font-bold mt-2"
              onClick={() => setIsAddCustomerOpen(true)}
            >
              + Add First Customer
            </NeuButton>
          </NeuSurface>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomers.map((customer) => {
            const custEntries = entriesByCustomer[customer.id] || [];
            const totalDue = calculateCustomerDue(custEntries);
            const selectedDate = cardDates[customer.id] || todayStr;
            const dateEntry = custEntries.find((e) => e.date === selectedDate);
            const dateDue = dateEntry
              ? parseFloat(dateEntry.bill_amount || '0') -
                parseFloat(dateEntry.paid_amount || '0')
              : 0;

            return (
              <NeuSurface
                key={customer.id}
                variant="raised"
                radius="lg"
                className="p-4 flex flex-col gap-3 justify-between"
              >
                {/* Header: Name + Total Due */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base md:text-lg font-extrabold text-[var(--text-hero)] truncate">
                      {customer.name}
                    </h3>
                    {customer.phone && (
                      <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1 mt-0.5">
                        <Phone size={10} /> {customer.phone}
                      </p>
                    )}
                  </div>
                  <div className="flex items-start gap-2 shrink-0">
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-secondary)] block">
                        Total Due
                      </span>
                      <span
                        className={`text-base font-black ${
                          totalDue > 0
                            ? 'text-[var(--accent-danger)]'
                            : 'text-[var(--accent-success)]'
                        }`}
                      >
                        ₹{formatNumberClean(totalDue)}
                      </span>
                    </div>
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuCustomerId(
                            openMenuCustomerId === customer.id ? null : customer.id
                          )
                        }
                        className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        title="Customer options"
                      >
                        <MoreVertical size={16} />
                      </button>
                      {openMenuCustomerId === customer.id && (
                        <div
                          className="absolute right-0 top-8 z-30 w-40 rounded-xl bg-[var(--surface-base)] border border-black/10 dark:border-white/10 py-1 shadow-lg"
                          style={{ boxShadow: 'var(--shadow-raised-lg)' }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuCustomerId(null);
                              setCustomerLogs(getKhataLogs(customer.id));
                              setLogModalCustomer(customer);
                            }}
                            className="w-full px-3 py-2 text-left text-xs font-bold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                          >
                            <History size={13} />
                            <span>View Log</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuCustomerId(null);
                              setQuickPayAmount('');
                              setQuickPayCustomer(customer);
                            }}
                            className="w-full px-3 py-2 text-left text-xs font-bold text-[var(--accent-success)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                          >
                            <Banknote size={13} />
                            <span>Got Payment</span>
                          </button>
                          {totalDue > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                setOpenMenuCustomerId(null);
                                const text = `Namaste ${customer.name}, your total pending due at Parihar Brothers is ₹${formatNumberClean(totalDue)}.`;
                                if (Capacitor.isNativePlatform()) {
                                  await Share.share({
                                    title: `Khata Due — ${customer.name}`,
                                    text,
                                    dialogTitle: 'Share Due Reminder',
                                  });
                                } else if (navigator.share) {
                                  await navigator.share({ title: `Khata Due — ${customer.name}`, text });
                                } else {
                                  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                                }
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-bold text-[var(--accent-primary)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                            >
                              <Share2 size={13} />
                              <span>Share Due</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              setOpenMenuCustomerId(null);
                              if (window.confirm(`Delete ${customer.name} and all their khata records?`)) {
                                await deleteKhataCustomer(customer.id);
                                showToast(`Deleted ${customer.name}`);
                              }
                            }}
                            className="w-full px-3 py-2 text-left text-xs font-bold text-[var(--accent-danger)] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Date Picker inside Card */}
                <div className="flex items-center gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                  <div className="relative flex-1 min-w-0">
                    <Calendar
                      size={14}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none"
                    />
                    <input
                      type="date"
                      value={selectedDate}
                      max={todayStr}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && val <= todayStr) {
                          setCardDates((prev) => ({
                            ...prev,
                            [customer.id]: val,
                          }));
                        }
                      }}
                      className="w-full pl-8 pr-2 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--surface-base)] text-[var(--text-primary)] border border-black/10 dark:border-white/10 focus:outline-none"
                      style={{ boxShadow: 'var(--shadow-pressed)' }}
                    />
                  </div>
                  <NeuButton
                    variant="primary"
                    radius="sm"
                    className="px-2.5 py-1.5 text-[11px] font-bold shrink-0 whitespace-nowrap"
                    onClick={() => openDateModal(customer, selectedDate)}
                  >
                    {dateEntry ? 'View / Edit' : '+ Record'}
                  </NeuButton>
                </div>

                {/* Quick Preview for Selected Date */}
                {dateEntry && (
                  <div className="text-[11px] flex items-center justify-between px-2 py-1.5 rounded-md bg-black/5 dark:bg-white/5 text-[var(--text-secondary)]">
                    <span>
                      Bill: <strong className="text-[var(--text-primary)]">₹{formatNumberClean(parseFloat(dateEntry.bill_amount))}</strong>
                    </span>
                    <span>
                      Paid: <strong className="text-[var(--accent-success)]">₹{formatNumberClean(parseFloat(dateEntry.paid_amount))}</strong>
                    </span>
                    <span>
                      Rem: <strong className="text-[var(--accent-danger)]">₹{formatNumberClean(dateDue)}</strong>
                    </span>
                  </div>
                )}
              </NeuSurface>
            );
          })}
        </div>
      )}

      {/* Add Customer Modal */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-extrabold text-[var(--text-hero)]">
                Add Khata Customer
              </h2>
              <button
                type="button"
                onClick={() => setIsAddCustomerOpen(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1">
                  Customer Name *
                </label>
                <NeuInput
                  radius="md"
                  placeholder="e.g. Ramesh Kirana"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1">
                  Phone (Optional)
                </label>
                <NeuInput
                  radius="md"
                  placeholder="e.g. 9876543210"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                />
              </div>
              <NeuButton
                type="submit"
                variant="primary"
                radius="md"
                className="w-full py-2.5 text-xs font-bold mt-2"
                disabled={isSavingCustomer}
              >
                {isSavingCustomer ? 'Saving...' : 'Save Customer'}
              </NeuButton>
            </form>
          </NeuSurface>
        </div>
      )}

      {/* Date-Wise Entry & Photo Modal */}
      {activeModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-md p-5 my-auto">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--text-hero)]">
                  {activeModal.customer.name}
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)] font-semibold">
                  Date: {activeModal.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1">
                    Today's Bill (₹)
                  </label>
                  <NeuInput
                    type="number"
                    step="0.01"
                    radius="md"
                    icon={<IndianRupee size={14} />}
                    placeholder="0.00"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1">
                    Paid Amount (₹)
                  </label>
                  <NeuInput
                    type="number"
                    step="0.01"
                    radius="md"
                    icon={<IndianRupee size={14} />}
                    placeholder="0.00"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1">
                  Notes (Optional)
                </label>
                <NeuInput
                  radius="md"
                  placeholder="e.g. Paid via UPI, remaining next week"
                  value={entryNotes}
                  onChange={(e) => setEntryNotes(e.target.value)}
                />
              </div>

              {/* Photo Capture & Import */}
              <div>
                <label className="text-[11px] font-bold uppercase text-[var(--text-secondary)] block mb-1.5">
                  Bill Photos (Auto-compressed)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  <NeuButton
                    type="button"
                    variant="neutral"
                    radius="md"
                    className="flex-1 py-2 px-2 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isUploadingPhoto}
                  >
                    <Camera size={14} className="shrink-0" />
                    <span>Capture Photo</span>
                  </NeuButton>
                  <NeuButton
                    type="button"
                    variant="neutral"
                    radius="md"
                    className="flex-1 py-2 px-2 text-[11px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isUploadingPhoto}
                  >
                    <ImagePlus size={14} className="shrink-0" />
                    <span>Import Photo</span>
                  </NeuButton>
                </div>

                {isUploadingPhoto && (
                  <div className="flex items-center gap-2 text-xs text-[var(--accent-primary)] mt-2">
                    <Loader2 size={14} className="animate-spin" />
                    <span>Compressing & uploading...</span>
                  </div>
                )}

                {photoUrls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 mt-3">
                    {photoUrls.map((url, idx) => (
                      <div key={idx} className="relative group aspect-square rounded-lg overflow-hidden border border-black/10 dark:border-white/10">
                        <img
                          src={url}
                          alt={`Bill ${idx + 1}`}
                          className="w-full h-full object-cover cursor-pointer"
                          onClick={() => setZoomedPhoto(url)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600"
                          title="Remove photo"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <NeuButton
                type="submit"
                variant="primary"
                radius="md"
                className="w-full py-2.5 text-xs font-bold mt-2"
                disabled={isSavingEntry || isUploadingPhoto}
              >
                {isSavingEntry ? 'Saving...' : 'Save Record'}
              </NeuButton>
            </form>
          </NeuSurface>
        </div>
      )}

      {/* Quick Payment Modal */}
      {quickPayCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-xs p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-extrabold text-[var(--text-hero)]">
                Got Payment — {quickPayCustomer.name}
              </h2>
              <button
                type="button"
                onClick={() => setQuickPayCustomer(null)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!quickPayAmount || parseFloat(quickPayAmount) <= 0) {
                  showToast('Enter valid amount');
                  return;
                }
                await saveKhataEntry({
                  customer: quickPayCustomer.id,
                  date: todayStr,
                  bill_amount: '0',
                  paid_amount: quickPayAmount,
                  notes: 'Payment received',
                  photo_urls: [],
                  source: 'Payment',
                });
                showToast(`Recorded ₹${quickPayAmount} payment`);
                setQuickPayCustomer(null);
              }}
              className="space-y-3"
            >
              <NeuInput
                type="number"
                step="0.01"
                radius="md"
                icon={<IndianRupee size={14} />}
                placeholder="Amount received (₹)"
                value={quickPayAmount}
                onChange={(e) => setQuickPayAmount(e.target.value)}
                autoFocus
                required
              />
              <NeuButton type="submit" variant="primary" radius="md" className="w-full py-2.5 text-xs font-bold">
                Save Payment
              </NeuButton>
            </form>
          </NeuSurface>
        </div>
      )}

      {/* Khata Activity Log Modal */}
      {logModalCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pb-28 md:pb-4 bg-black/40 backdrop-blur-xs">
          <NeuSurface variant="raised-lg" radius="lg" className="w-full max-w-md p-5 max-h-[75vh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[var(--text-hero)] flex items-center gap-2">
                  <History size={16} className="text-[var(--accent-primary)]" />
                  <span>{logModalCustomer.name} — Activity Log</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setLogModalCustomer(null)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {customerLogs.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] text-center py-6">
                  No activity logged yet for this customer.
                </p>
              ) : (
                customerLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-[var(--surface-base)] border border-black/5 dark:border-white/5 text-xs space-y-1"
                    style={{ boxShadow: 'var(--shadow-subtle)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--text-hero)]">
                        {log.date} •{' '}
                        {new Date(log.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          log.source === 'Bill'
                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                            : log.source === 'Payment'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {log.source}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>
                        Bill: <strong className="text-[var(--text-primary)]">₹{log.billAmount}</strong> | Paid:{' '}
                        <strong className="text-[var(--accent-success)]">₹{log.paidAmount}</strong>
                      </span>
                      <span className="font-semibold">by {log.user}</span>
                    </div>
                    {log.notes && (
                      <p className="text-[10px] text-[var(--text-secondary)] italic">{log.notes}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </NeuSurface>
        </div>
      )}

      {/* Photo Lightbox */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <img
            src={zoomedPhoto}
            alt="Bill full view"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
          />
        </div>
      )}
    </div>
  );
};
