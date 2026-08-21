import React, { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  TrendingUp,
  TrendingDown,
  CheckCircle,
  Receipt,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { db } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuButton, NeuSurface } from '../components/neu';
import { DateNavigator } from '../components/DateNavigator';
import { EntryRow } from '../components/EntryRow';
import { EntryModal } from '../components/EntryModal';
import { formatCurrency } from '../services/billingService';
import {
  formatLocalDate,
  calculateDailySummary,
  createDailySale,
  updateDailySale,
  deleteDailySale,
  createDailyExpense,
  updateDailyExpense,
  deleteDailyExpense,
  syncDailyBalance,
  type DailySummary,
} from '../services/dailyBusinessService';

export const DailyScreen: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState<string>(() => formatLocalDate(new Date()));
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Collapse state
  const [salesCollapsed, setSalesCollapsed] = useState(false);
  const [expensesCollapsed, setExpensesCollapsed] = useState(false);

  // Scroll references for row sliding
  const salesScrollRef = useRef<HTMLDivElement>(null);
  const expensesScrollRef = useRef<HTMLDivElement>(null);

  // Full-screen modal / Zoom state
  const [zoomView, setZoomView] = useState<'sale' | 'expense' | null>(null);

  // Modal State for Add / Edit
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    type: 'sale' | 'expense';
    data?: any | null;
  }>({
    isOpen: false,
    type: 'sale',
    data: null,
  });

  // 1. Reactive Queries from Dexie for selectedDate
  const sales = useLiveQuery(
    () => db.dailySales.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );

  const expenses = useLiveQuery(
    () => db.dailyExpenses.where('date').equals(selectedDate).toArray(),
    [selectedDate]
  );

  // 2. Reactive Summary & Balances
  const summary = useLiveQuery(async (): Promise<DailySummary> => {
    const s = sales || [];
    const e = expenses || [];
    return calculateDailySummary(selectedDate, s, e);
  }, [selectedDate, sales, expenses]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const scrollContainer = (ref: React.RefObject<HTMLDivElement | null>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -180 : 180;
      ref.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleOpenAdd = (type: 'sale' | 'expense') => {
    setModalState({ isOpen: true, type, data: null });
  };

  const handleOpenEdit = (type: 'sale' | 'expense', entry: any) => {
    setModalState({ isOpen: true, type, data: entry });
  };

  const handleSaveEntry = async (payload: {
    amount: string;
    customer_name?: string;
    description?: string;
  }) => {
    if (modalState.type === 'sale') {
      if (modalState.data?.id) {
        await updateDailySale(modalState.data.id, payload);
        showToast('Sale updated successfully');
      } else {
        await createDailySale({
          date: selectedDate,
          amount: payload.amount,
          customer_name: payload.customer_name,
          description: payload.description,
        });
        showToast('Sale recorded');
      }
    } else {
      if (modalState.data?.id) {
        await updateDailyExpense(modalState.data.id, {
          amount: payload.amount,
          description: payload.description,
        });
        showToast('Expense updated successfully');
      } else {
        await createDailyExpense({
          date: selectedDate,
          amount: payload.amount,
          description: payload.description || 'General Expense',
        });
        showToast('Expense recorded');
      }
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (modalState.type === 'sale') {
      await deleteDailySale(id);
      showToast('Sale deleted');
    } else {
      await deleteDailyExpense(id);
      showToast('Expense deleted');
    }
    setModalState({ isOpen: false, type: 'sale', data: null });
  };

  const handleFinalizeDay = async () => {
    await syncDailyBalance(selectedDate);
    showToast('Day balances calculated & synced!');
  };

  const salesList = sales || [];
  const expensesList = expenses || [];

  const defaultSummary: DailySummary = {
    date: selectedDate,
    totalSales: 0,
    totalExpenses: 0,
    revenue: 0,
    previousBalance: 0,
    currentBalance: 0,
  };

  const currentSummary = summary || defaultSummary;

  return (
    <div className="flex-1 flex flex-col pb-28 max-w-lg mx-auto w-full px-4 animate-fade-in">
      <AppHeader title="Daily Business" subtitle="Sales, Expenses & Balance Ledger" />

      {/* Floating Toast Notification on Bottom Center */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 animate-fade-in pointer-events-none">
          <NeuSurface
            variant="raised-lg"
            radius="full"
            className="px-4 py-2.5 flex items-center gap-2 text-xs font-extrabold text-[var(--accent-success)] border border-[var(--accent-success)]/30 shadow-xl bg-[var(--surface-base)]"
          >
            <CheckCircle size={15} />
            <span>{toastMessage}</span>
          </NeuSurface>
        </div>
      )}

      {/* Compact Date Navigator */}
      <DateNavigator
        selectedDate={selectedDate}
        onSelectDate={(dateStr) => setSelectedDate(dateStr)}
      />

      {/* Add Action Buttons */}
      <div className="grid grid-cols-2 gap-3 mt-2 mb-3">
        <NeuButton
          variant="neutral"
          radius="md"
          className="py-3 px-3 text-xs font-bold flex items-center justify-center gap-2"
          onClick={() => handleOpenAdd('sale')}
        >
          <TrendingUp size={16} className="text-[var(--accent-success)]" />
          <span>+ Add Sale</span>
        </NeuButton>

        <NeuButton
          variant="neutral"
          radius="md"
          className="py-3 px-3 text-xs font-bold flex items-center justify-center gap-2"
          onClick={() => handleOpenAdd('expense')}
        >
          <TrendingDown size={16} className="text-[var(--accent-danger)]" />
          <span>+ Add Expense</span>
        </NeuButton>
      </div>

      {/* Section 1: Sales Entries — Horizontally scrollable tiles with slide buttons */}
      <div className="mt-1">
        {/* Header with Zoom & Collapse */}
        <div className="w-full flex items-center justify-between px-1 mb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSalesCollapsed((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Receipt size={13} className="text-[var(--accent-success)]" />
              <span>Today's Sales ({salesList.length})</span>
              {salesCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>

            {/* Zoom / Fullscreen Button */}
            {salesList.length > 0 && (
              <button
                type="button"
                onClick={() => setZoomView('sale')}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                title="View all sales full-screen"
              >
                <Maximize2 size={12} />
              </button>
            )}
          </div>

          <span className="text-xs font-bold text-[var(--accent-success)]">
            +₹{currentSummary.totalSales.toFixed(2)}
          </span>
        </div>

        {!salesCollapsed && (
          salesList.length === 0 ? (
            <NeuSurface
              variant="subtle"
              radius="md"
              className="py-4 px-3 text-center my-1 text-[var(--text-secondary)]"
            >
              <p className="text-xs font-medium">No sales recorded for this date.</p>
            </NeuSurface>
          ) : (
            <div className="relative flex items-center group">
              {/* Left scroll arrow */}
              {salesList.length > 3 && (
                <button
                  type="button"
                  onClick={() => scrollContainer(salesScrollRef, 'left')}
                  className="absolute left-0 z-10 -translate-x-1 w-6 h-6 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title="Scroll Left"
                >
                  <ChevronLeft size={14} />
                </button>
              )}

              {/* Horizontally scrollable tiles container */}
              <div
                ref={salesScrollRef}
                className="flex-1 flex gap-2 overflow-x-auto pb-1 px-1 no-scrollbar"
                style={{ scrollSnapType: 'x mandatory' }}
              >
                {salesList.map((sale) => (
                  <div
                    key={sale.id}
                    className="flex-shrink-0 w-[calc(33.33%-6px)]"
                    style={{ scrollSnapAlign: 'start', minWidth: '102px', maxWidth: '130px' }}
                  >
                    <EntryRow
                      type="sale"
                      entry={sale}
                      variant="tile"
                      onEdit={(entry) => handleOpenEdit('sale', entry)}
                    />
                  </div>
                ))}
              </div>

              {/* Right scroll arrow */}
              {salesList.length > 3 && (
                <button
                  type="button"
                  onClick={() => scrollContainer(salesScrollRef, 'right')}
                  className="absolute right-0 z-10 translate-x-1 w-6 h-6 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title="Scroll Right"
                >
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
          )
        )}
      </div>

      {/* Section 2: Expense Entries — Horizontally scrollable tiles with slide buttons */}
      <div className="mt-4">
        {/* Header with Zoom & Collapse */}
        <div className="w-full flex items-center justify-between px-1 mb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExpensesCollapsed((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ShoppingBag size={13} className="text-[var(--accent-danger)]" />
              <span>Today's Expenses ({expensesList.length})</span>
              {expensesCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>

            {/* Zoom / Fullscreen Button */}
            {expensesList.length > 0 && (
              <button
                type="button"
                onClick={() => setZoomView('expense')}
                className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] transition-colors"
                title="View all expenses full-screen"
              >
                <Maximize2 size={12} />
              </button>
            )}
          </div>

          <span className="text-xs font-bold text-[var(--accent-danger)]">
            -₹{currentSummary.totalExpenses.toFixed(2)}
          </span>
        </div>

        {!expensesCollapsed && (
          expensesList.length === 0 ? (
            <NeuSurface
              variant="subtle"
              radius="md"
              className="py-4 px-3 text-center my-1 text-[var(--text-secondary)]"
            >
              <p className="text-xs font-medium">No expenses recorded for this date.</p>
            </NeuSurface>
          ) : (
            <div className="relative flex items-center group">
              {/* Left scroll arrow */}
              {expensesList.length > 3 && (
                <button
                  type="button"
                  onClick={() => scrollContainer(expensesScrollRef, 'left')}
                  className="absolute left-0 z-10 -translate-x-1 w-6 h-6 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title="Scroll Left"
                >
                  <ChevronLeft size={14} />
                </button>
              )}

              {/* Horizontally scrollable tiles container for expenses */}
              <div
                ref={expensesScrollRef}
                className="flex-1 flex gap-2 overflow-x-auto pb-1 px-1 no-scrollbar"
                style={{ scrollSnapType: 'x mandatory' }}
              >
                {expensesList.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex-shrink-0 w-[calc(33.33%-6px)]"
                    style={{ scrollSnapAlign: 'start', minWidth: '102px', maxWidth: '130px' }}
                  >
                    <EntryRow
                      type="expense"
                      entry={expense}
                      variant="tile"
                      onEdit={(entry) => handleOpenEdit('expense', entry)}
                    />
                  </div>
                ))}
              </div>

              {/* Right scroll arrow */}
              {expensesList.length > 3 && (
                <button
                  type="button"
                  onClick={() => scrollContainer(expensesScrollRef, 'right')}
                  className="absolute right-0 z-10 translate-x-1 w-6 h-6 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title="Scroll Right"
                >
                  <ChevronRight size={14} />
                </button>
              )}
            </div>
          )
        )}
      </div>

      {/* ── Balance Summary Card (Shown as the Revenue calculation block) ── */}
      <div className="mt-5 mb-2">
        <NeuSurface
          variant="raised-lg"
          radius="lg"
          className="p-4 flex flex-col gap-3 border border-white/20 dark:border-black/20"
        >
          {/* Top Row: Current Balance */}
          <div className="flex items-center justify-between pb-2 border-b border-black/5 dark:border-white/5">
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--text-secondary)] block">
                Current Balance
              </span>
              <span className="text-2xl font-black text-[var(--text-hero)] tracking-tight">
                {formatCurrency(currentSummary.currentBalance)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleFinalizeDay}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--accent-primary)] hover:scale-105 active:scale-95 transition-transform"
              style={{
                backgroundColor: 'var(--surface-base)',
                boxShadow: 'var(--shadow-pressed)',
              }}
              title="Sync & Finalize Balance"
            >
              <Wallet size={20} />
            </button>
          </div>

          {/* Bottom Breakdown Row */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--text-secondary)]">
                Prev Balance
              </span>
              <span className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
                {formatCurrency(currentSummary.previousBalance)}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--accent-success)] flex items-center gap-0.5">
                <ArrowUpRight size={11} /> Sales
              </span>
              <span className="text-xs font-black text-[var(--accent-success)] mt-0.5">
                +{formatCurrency(currentSummary.totalSales)}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--accent-danger)] flex items-center gap-0.5">
                <ArrowDownRight size={11} /> Expense
              </span>
              <span className="text-xs font-black text-[var(--accent-danger)] mt-0.5">
                -{formatCurrency(currentSummary.totalExpenses)}
              </span>
            </div>
          </div>
        </NeuSurface>
      </div>

      {/* ── Fullscreen Zoom Detail Modal for Sales / Expenses ── */}
      {zoomView && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[var(--surface-base)] p-4 animate-fade-in overflow-y-auto">
          <div className="max-w-md mx-auto w-full flex-1 flex flex-col pb-6">
            {/* Modal Header */}
            <div className="flex items-center justify-between py-2 border-b border-black/5 dark:border-white/5 mb-3">
              <div className="flex items-center gap-2">
                {zoomView === 'sale' ? (
                  <Receipt size={18} className="text-[var(--accent-success)]" />
                ) : (
                  <ShoppingBag size={18} className="text-[var(--accent-danger)]" />
                )}
                <h3 className="text-sm font-extrabold text-[var(--text-hero)]">
                  {zoomView === 'sale' ? `All Sales (${salesList.length})` : `All Expenses (${expensesList.length})`}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setZoomView(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Total Banner */}
            <NeuSurface variant="subtle" radius="md" className="p-3 mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-secondary)]">Total Amount</span>
              <span
                className={`text-base font-extrabold ${
                  zoomView === 'sale' ? 'text-[var(--accent-success)]' : 'text-[var(--accent-danger)]'
                }`}
              >
                {zoomView === 'sale'
                  ? `+₹${currentSummary.totalSales.toFixed(2)}`
                  : `-₹${currentSummary.totalExpenses.toFixed(2)}`}
              </span>
            </NeuSurface>

            {/* List items in full detail */}
            <div className="flex-1 space-y-2 overflow-y-auto">
              {(zoomView === 'sale' ? salesList : expensesList).map((entry) => (
                <EntryRow
                  key={entry.id}
                  type={zoomView}
                  entry={entry}
                  variant="row"
                  onEdit={(item) => {
                    setZoomView(null);
                    handleOpenEdit(zoomView, item);
                  }}
                />
              ))}
            </div>

            {/* Add Button at bottom of Zoom Modal */}
            <div className="pt-3">
              <NeuButton
                variant="primary"
                radius="md"
                className={`w-full py-3 text-xs font-bold ${
                  zoomView === 'expense' ? 'bg-[var(--accent-danger)] text-white' : ''
                }`}
                onClick={() => {
                  const t = zoomView;
                  setZoomView(null);
                  handleOpenAdd(t);
                }}
              >
                {zoomView === 'sale' ? '+ Add New Sale' : '+ Add New Expense'}
              </NeuButton>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Entry Modal */}
      <EntryModal
        isOpen={modalState.isOpen}
        type={modalState.type}
        initialData={modalState.data}
        onClose={() => setModalState({ isOpen: false, type: 'sale', data: null })}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
      />
    </div>
  );
};
