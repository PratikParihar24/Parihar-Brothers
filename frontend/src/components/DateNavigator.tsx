import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { parseLocalDate, formatLocalDate } from '../services/dailyBusinessService';

interface DateNavigatorProps {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (dateStr: string) => void;
}

export const DateNavigator: React.FC<DateNavigatorProps> = ({
  selectedDate,
  onSelectDate,
}) => {
  const calendarInputRef = useRef<HTMLInputElement>(null);
  const currentDate = parseLocalDate(selectedDate);
  const todayStr = formatLocalDate(new Date());

  // Generate 21 days: past 14 + today + next 6
  const days = [];
  for (let i = -14; i <= 6; i++) {
    const d = new Date(currentDate);
    d.setDate(d.getDate() + i);
    const dateStr = formatLocalDate(d);
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    const dayNum = d.getDate();
    const monthShort = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    const isSelected = dateStr === selectedDate;
    const isToday = dateStr === todayStr;

    days.push({ dateStr, weekday, dayNum, monthShort, isSelected, isToday });
  }

  const handleCalendarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value) {
      onSelectDate(e.target.value);
    }
  };

  const isNotToday = selectedDate !== todayStr;

  return (
    <div className="w-full my-2">
      {/* Strip row: calendar icon left + day tiles */}
      <div className="flex items-center gap-2">
        {/* Calendar Icon Button — left aligned */}
        <div className="relative flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              if (calendarInputRef.current?.showPicker) {
                calendarInputRef.current.showPicker();
              } else {
                calendarInputRef.current?.click();
              }
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center transition-all duration-[var(--transition-fast)] active:scale-95"
            style={{
              backgroundColor: 'var(--surface-base)',
              boxShadow: isNotToday ? 'var(--shadow-pressed)' : 'var(--shadow-raised)',
            }}
            title="Pick a date"
            aria-label="Open date picker"
          >
            <Calendar size={15} className="text-[var(--accent-primary)]" />
            {isNotToday && (
              <span
                className="absolute inset-0 rounded-full animate-pulse pointer-events-none"
                style={{ boxShadow: '0 0 0 2px var(--accent-primary)' }}
              />
            )}
          </button>

          {/* Hidden native date picker */}
          <input
            ref={calendarInputRef}
            type="date"
            value={selectedDate}
            onChange={handleCalendarChange}
            className="absolute opacity-0 pointer-events-none w-0 h-0 top-0 left-0"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>

        {/* Horizontal 7-day Strip — scrollable */}
        <div
          className="flex-1 flex items-stretch gap-1.5 overflow-x-auto pb-1 no-scrollbar"
          style={{ scrollSnapType: 'x mandatory' }}
        >
          {days.map((d) => (
            <button
              key={d.dateStr}
              type="button"
              onClick={() => onSelectDate(d.dateStr)}
              className={`flex-shrink-0 w-[42px] py-2 px-1 rounded-[var(--radius-sm)] flex flex-col items-center justify-center transition-all duration-[var(--transition-fast)] cursor-pointer select-none ${d.isSelected
                  ? 'text-[var(--accent-primary)] font-bold scale-[1.05]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              style={{
                scrollSnapAlign: 'center',
                backgroundColor: 'var(--surface-base)',
                boxShadow: d.isSelected ? 'var(--shadow-pressed)' : 'var(--shadow-subtle)',
                border: d.isSelected
                  ? '1.5px solid var(--accent-primary)'
                  : d.isToday
                    ? '1px dashed var(--accent-primary)'
                    : '1px solid transparent',
              }}
            >
              <span className="text-[8px] font-extrabold uppercase tracking-tight leading-none">
                {d.weekday}
              </span>
              <span className="text-sm font-extrabold mt-0.5 leading-none">
                {d.dayNum}
              </span>
              {d.dayNum === 1 && (
                <span className="text-[7px] font-bold uppercase tracking-tight leading-none mt-0.5 text-[var(--accent-primary)]">
                  {d.monthShort}
                </span>
              )}
              {d.isToday && !d.isSelected && (
                <span className="w-1 h-1 rounded-full bg-[var(--accent-primary)] mt-0.5" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* "Back to Today" pill */}
      {isNotToday && (
        <div className="flex justify-center mt-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className="text-[10px] font-black uppercase tracking-widest text-[var(--accent-primary)] px-3 py-0.5 rounded-full transition-all duration-[var(--transition-fast)] active:scale-95"
            style={{
              backgroundColor: 'var(--surface-base)',
              boxShadow: 'var(--shadow-subtle)',
              border: '1px dashed var(--accent-primary)',
            }}
          >
            ↩ Back to Today
          </button>
        </div>
      )}
    </div>
  );
};
