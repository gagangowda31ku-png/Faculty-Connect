import React, { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { TimetableSlot } from '../types/index.ts';

interface TimetableGridProps {
  slots: TimetableSlot[];
  mode?: 'daily' | 'weekly';
  onDeleteSlot?: (slotId: number) => void;
  deletingId?: number | null;
}

const WEEKDAYS = [
  { dow: 1, short: 'Mon', label: 'Monday' },
  { dow: 2, short: 'Tue', label: 'Tuesday' },
  { dow: 3, short: 'Wed', label: 'Wednesday' },
  { dow: 4, short: 'Thu', label: 'Thursday' },
  { dow: 5, short: 'Fri', label: 'Friday' },
];

const SESSION_STYLES: Record<
  string,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  lecture: {
    label: 'Lecture',
    textClass: 'text-blue-800',
    bgClass: 'bg-blue-50/70',
    borderClass: 'border-blue-200',
  },
  lab: {
    label: 'Lab Session',
    textClass: 'text-indigo-800',
    bgClass: 'bg-indigo-50/70',
    borderClass: 'border-indigo-200',
  },
  consultation: {
    label: 'Consultation',
    textClass: 'text-teal-800',
    bgClass: 'bg-teal-50/70',
    borderClass: 'border-teal-200',
  },
  free: {
    label: 'Free Period',
    textClass: 'text-emerald-800',
    bgClass: 'bg-emerald-50/60',
    borderClass: 'border-emerald-200',
  },
};

export const TimetableGrid: React.FC<TimetableGridProps> = ({
  slots,
  mode: initialMode = 'weekly',
  onDeleteSlot,
  deletingId,
}) => {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>(initialMode);
  const defaultDow = (() => {
    const d = new Date().getDay();
    return d >= 1 && d <= 5 ? d : 1;
  })();
  const [selectedDay, setSelectedDay] = useState<number>(defaultDow);

  const sortedSlots = useMemo(() => {
    return [...slots].sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      return a.startTime.localeCompare(b.startTime);
    });
  }, [slots]);

  const dailySlots = useMemo(
    () => sortedSlots.filter((s) => s.dayOfWeek === selectedDay),
    [sortedSlots, selectedDay]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'weekly'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'daily'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily View
          </button>
        </div>

        {viewMode === 'daily' && (
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {WEEKDAYS.map((day) => (
              <button
                key={day.dow}
                type="button"
                onClick={() => setSelectedDay(day.dow)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedDay === day.dow
                    ? 'bg-white text-[#0F2544] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {day.short}
              </button>
            ))}
          </div>
        )}
      </div>

      {viewMode === 'weekly' ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {WEEKDAYS.map((day) => {
            const dayItems = sortedSlots.filter((s) => s.dayOfWeek === day.dow);
            return (
              <div
                key={day.dow}
                className="bg-slate-50/70 border border-slate-200 rounded-xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="font-display font-semibold text-xs text-[#0F2544]">
                    {day.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {dayItems.length} slots
                  </span>
                </div>

                {dayItems.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No sessions assigned yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dayItems.map((slot) => {
                      const st =
                        SESSION_STYLES[slot.sessionType] || SESSION_STYLES.free;
                      return (
                        <div
                          key={slot.id}
                          className={`border ${st.borderClass} ${st.bgClass} rounded-lg p-2.5 space-y-1`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-mono tabular-nums font-medium text-slate-700">
                              {slot.startTime}–{slot.endTime}
                            </span>
                            {onDeleteSlot && (
                              <button
                                type="button"
                                onClick={() => onDeleteSlot(slot.id)}
                                disabled={deletingId === slot.id}
                                aria-label="Remove timetable slot"
                                className="text-slate-400 hover:text-red-600 transition-colors p-0.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className={`text-xs font-medium ${st.textClass}`}>
                            {slot.subject}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {st.label}
                            {slot.courseCode ? ` · ${slot.courseCode}` : ''}
                            {slot.classroom ? ` · ${slot.classroom.code}` : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {dailySlots.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No timetable sessions assigned for{' '}
              {WEEKDAYS.find((d) => d.dow === selectedDay)?.label} — Admin can
              assign schedules in the Admin Console.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Subject / Session</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Room</th>
                    {onDeleteSlot && <th className="py-2.5 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {dailySlots.map((slot) => {
                    const st =
                      SESSION_STYLES[slot.sessionType] || SESSION_STYLES.free;
                    return (
                      <tr key={slot.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {slot.startTime} – {slot.endTime}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {slot.subject}
                          {slot.courseCode && (
                            <span className="ml-2 font-mono text-slate-500 font-normal">
                              {slot.courseCode}
                            </span>
                          )}
                        </td>
                        <td className={`py-3 px-4 font-medium ${st.textClass}`}>
                          {st.label}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono">
                          {slot.classroom
                            ? `${slot.classroom.code} · ${slot.classroom.buildingName}`
                            : 'Office'}
                        </td>
                        {onDeleteSlot && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slot.id)}
                              disabled={deletingId === slot.id}
                              className="text-slate-400 hover:text-red-600 p-1"
                              aria-label="Delete slot"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
