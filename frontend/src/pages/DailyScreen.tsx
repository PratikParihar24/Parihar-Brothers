import React, { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  TrendingUp,
  TrendingDown,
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
  Printer,
} from 'lucide-react';
import { db } from '../db/schema';
import { AppHeader } from '../components/AppHeader';
import { NeuButton, NeuSurface } from '../components/neu';
import { DateNavigator } from '../components/DateNavigator';
import { EntryRow } from '../components/EntryRow';
import { EntryModal } from '../components/EntryModal';
import { DailySummaryModal } from '../components/DailySummaryModal';
import { formatCurrency, formatNumberClean } from '../services/billingService';
import { useToast } from '../context/ToastContext';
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
  const { showToast } = useToast();
  const [selectedDate, setSelectedDate] = useState<string>(() => formatLocalDate(new Date()));

  // Collapse state
  const [salesCollapsed, setSalesCollapsed] = useState(false);
  const [expensesCollapsed, setExpensesCollapsed] = useState(false);

  // Scroll references for row sliding
  const salesScrollRef = useRef<HTMLDivElement>(null);
  const expensesScrollRef = useRef<HTMLDivElement>(null);

  // Full-screen modal / Zoom state
  const [zoomView, setZoomView] = useState<'sale' | 'expense' | null>(null);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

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

  const scrollContainer = (ref: React.RefObject<HTMLDivElement | null>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = direction === 'left' ? -160 : 160;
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
    <div className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+7rem)] md:pb-8 max-w-lg md:max-w-6xl mx-auto w-full px-4 md:px-8 animate-fade-in">
      <AppHeader title="Daily Business" subtitle="Track daily sales revenue, operating expenses, and balances" />

      {/* 7-Day Centered Date Navigator */}
      <DateNavigator
        selectedDate={selectedDate}
        onSelectDate={(dateStr) => setSelectedDate(dateStr)}
      />

      {/* Add Action Buttons */}
      <div className="grid grid-cols-2 gap-3 mt-2 mb-3 md:mt-4 md:mb-5">
        <NeuButton
          variant="neutral"
          radius="md"
          className="py-2.5 px-2.5 text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
          onClick={() => handleOpenAdd('sale')}
        >
          <TrendingUp size={15} className="text-[var(--accent-success)] shrink-0" />
          <span>+ Add Sale</span>
        </NeuButton>

        <NeuButton
          variant="neutral"
          radius="md"
          className="py-2.5 px-2.5 text-xs md:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
          onClick={() => handleOpenAdd('expense')}
        >
          <TrendingDown size={15} className="text-[var(--accent-danger)] shrink-0" />
          <span>+ Add Expense</span>
        </NeuButton>
      </div>

      {/* Two-Column Split on Desktop: Sales on Left, Expenses on Right */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mt-1">
        {/* Section 1: Sales Entries */}
        <div className="flex flex-col">
          {/* Header with Zoom & Scroll Controls */}
          <div className="w-full flex items-center justify-between px-1 mb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSalesCollapsed((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Receipt size={13} className="text-[var(--accent-success)] shrink-0" />
                <span className="whitespace-nowrap">Today's Sales ({salesList.length})</span>
                {salesCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>

              {/* Zoom / Fullscreen Button */}
              {salesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setZoomView('sale')}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                  title="View all sales in full grid"
                >
                  <Maximize2 size={12} />
                </button>
              )}

              {/* Subtle < > Navigation Arrows in Header to avoid card clipping */}
              {salesList.length > 3 && !salesCollapsed && (
                <div className="flex items-center gap-1 ml-1 md:hidden">
                  <button
                    type="button"
                    onClick={() => scrollContainer(salesScrollRef, 'left')}
                    className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95"
                    title="Scroll Left"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollContainer(salesScrollRef, 'right')}
                    className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95"
                    title="Scroll Right"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              )}
            </div>

            <span className="text-xs font-bold text-[var(--accent-success)] whitespace-nowrap shrink-0">
              +₹{formatNumberClean(currentSummary.totalSales)}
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
              /* Horizontally scrollable tiles container on mobile, wrapped flex grid on desktop */
              <div
                ref={salesScrollRef}
                className="flex gap-2 overflow-x-auto pb-1 px-0.5 no-scrollbar md:flex-wrap md:overflow-visible"
                style={{ scrollSnapType: 'x mandatory' }}
              >
                {salesList.map((sale) => (
                  <div
                    key={sale.id}
                    className="flex-shrink-0 w-[110px] sm:w-[120px] md:w-[130px]"
                    style={{ scrollSnapAlign: 'start' }}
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
            )
          )}
        </div>

        {/* Section 2: Expense Entries */}
        <div className="flex flex-col mt-4 md:mt-0">
          {/* Header with Zoom & Scroll Controls */}
          <div className="w-full flex items-center justify-between px-1 mb-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExpensesCollapsed((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ShoppingBag size={13} className="text-[var(--accent-danger)] shrink-0" />
                <span className="whitespace-nowrap">Today's Expenses ({expensesList.length})</span>
                {expensesCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </button>

              {/* Zoom / Fullscreen Button */}
              {expensesList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setZoomView('expense')}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-danger)] transition-colors"
                  title="View all expenses in full grid"
                >
                  <Maximize2 size={12} />
                </button>
              )}

              {/* Subtle < > Navigation Arrows in Header */}
              {expensesList.length > 3 && !expensesCollapsed && (
                <div className="flex items-center gap-1 ml-1 md:hidden">
                  <button
                    type="button"
                    onClick={() => scrollContainer(expensesScrollRef, 'left')}
                    className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95"
                    title="Scroll Left"
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollContainer(expensesScrollRef, 'right')}
                    className="w-5 h-5 rounded-full flex items-center justify-center bg-[var(--surface-base)] shadow-[var(--shadow-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95"
                    title="Scroll Right"
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              )}
            </div>

            <span className="text-xs font-bold text-[var(--accent-danger)] whitespace-nowrap shrink-0">
              -₹{formatNumberClean(currentSummary.totalExpenses)}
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
              /* Horizontally scrollable tiles container on mobile, wrapped flex grid on desktop */
              <div
                ref={expensesScrollRef}
                className="flex gap-2 overflow-x-auto pb-1 px-0.5 no-scrollbar md:flex-wrap md:overflow-visible"
                style={{ scrollSnapType: 'x mandatory' }}
              >
                {expensesList.map((expense) => (
                  <div
                    key={expense.id}
                    className="flex-shrink-0 w-[110px] sm:w-[120px] md:w-[130px]"
                    style={{ scrollSnapAlign: 'start' }}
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
            )
          )}
        </div>
      </div>

      {/* ── Balance Summary Card ── */}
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPrintOpen(true)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-primary)] hover:scale-105 active:scale-95 transition-transform"
                style={{
                  backgroundColor: 'var(--surface-base)',
                  boxShadow: 'var(--shadow-pressed)',
                }}
                title="Print / Save Daily Summary Slip"
              >
                <Printer size={18} />
              </button>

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

      {/* ── Fullscreen Zoom Detail Modal for Sales / Expenses (Grid of 3-4 Box Cards per row) ── */}
      {zoomView && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[var(--surface-base)] p-4 animate-fade-in overflow-y-auto">
          <div className="max-w-lg mx-auto w-full flex-1 flex flex-col pb-6">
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
                  ? `+₹${formatNumberClean(currentSummary.totalSales)}`
                  : `-₹${formatNumberClean(currentSummary.totalExpenses)}`}
              </span>
            </NeuSurface>

            {/* 3-Column Grid of matching Tile Box Cards */}
            <div className="flex-1 grid grid-cols-3 gap-2 overflow-y-auto pr-0.5 pb-2 auto-rows-max">
              {(zoomView === 'sale' ? salesList : expensesList).map((entry) => (
                <div key={entry.id} className="min-w-0">
                  <EntryRow
                    type={zoomView}
                    entry={entry}
                    variant="tile"
                    onEdit={(item) => {
                      setZoomView(null);
                      handleOpenEdit(zoomView, item);
                    }}
                  />
                </div>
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

      {/* Daily Summary Slip / Print Modal */}
      <DailySummaryModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        date={selectedDate}
        sales={salesList}
        expenses={expensesList}
        summary={currentSummary}
      />
    </div>
  );
};
