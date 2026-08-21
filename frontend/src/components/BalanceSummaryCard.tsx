import React from 'react';
import { type DailySummary } from '../services/dailyBusinessService';
import { formatCurrency } from '../services/billingService';
import { NeuSurface } from './neu';
import { ArrowUpRight, ArrowDownRight, Wallet } from 'lucide-react';

interface BalanceSummaryCardProps {
  summary: DailySummary;
}

export const BalanceSummaryCard: React.FC<BalanceSummaryCardProps> = ({ summary }) => {
  return (
    <NeuSurface
      variant="raised-lg"
      radius="lg"
      className="p-4 my-2.5 flex flex-col gap-3.5 border border-white/20 dark:border-black/20"
    >
      {/* Level 1 Hero: Current Balance */}
      <div className="flex items-center justify-between pb-2 border-b border-black/5 dark:border-white/5">
        <div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--text-secondary)] block">
            Current Balance
          </span>
          <span className="text-2xl font-black text-[var(--text-hero)] tracking-tight">
            {formatCurrency(summary.currentBalance)}
          </span>
        </div>

        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--accent-primary)]"
          style={{
            backgroundColor: 'var(--surface-base)',
            boxShadow: 'var(--shadow-pressed)',
          }}
        >
          <Wallet size={20} />
        </div>
      </div>

      {/* Level 2: Previous Balance + Today's Sales + Today's Expenses */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {/* Previous Balance */}
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--text-secondary)]">
            Prev Balance
          </span>
          <span className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
            {formatCurrency(summary.previousBalance)}
          </span>
        </div>

        {/* Today's Sales */}
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--accent-success)] flex items-center gap-0.5">
            <ArrowUpRight size={11} /> Sales
          </span>
          <span className="text-xs font-black text-[var(--accent-success)] mt-0.5">
            +{formatCurrency(summary.totalSales)}
          </span>
        </div>

        {/* Today's Expenses */}
        <div className="flex flex-col items-center">
          <span className="text-[9px] font-bold uppercase tracking-tight text-[var(--accent-danger)] flex items-center gap-0.5">
            <ArrowDownRight size={11} /> Expense
          </span>
          <span className="text-xs font-black text-[var(--accent-danger)] mt-0.5">
            -{formatCurrency(summary.totalExpenses)}
          </span>
        </div>
      </div>
    </NeuSurface>
  );
};
