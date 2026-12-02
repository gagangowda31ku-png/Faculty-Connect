import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { FacultyMember } from '../types/index.ts';
import {
  formatRelativeTime,
  LocationTruthLabel,
  StatusIndicator,
} from './StatusIndicator.tsx';
import { TimetableGrid } from './TimetableGrid.tsx';

interface FacultyDetailModalProps {
  faculty: FacultyMember | null;
  initialTab?: 'schedule' | 'book';
  onClose: () => void;
  onLocateOnMap: (faculty: FacultyMember) => void;
  onAppointmentBooked: () => void;
}

interface OpenSlot {
  startTime: string;
  endTime: string;
  isConsultation: boolean;
}

function formatLocalDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getNextWeekdayISO(): string {
  const d = new Date();
  if (d.getHours() > 16 || (d.getHours() === 16 && d.getMinutes() >= 15)) {
    d.setDate(d.getDate() + 1);
  }
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return formatLocalDateISO(d);
}

export const FacultyDetailModal: React.FC<FacultyDetailModalProps> = ({
  faculty,
  initialTab = 'schedule',
  onClose,
  onLocateOnMap,
  onAppointmentBooked,
}) => {
  const { apiFetch } = useAuth();
  const [activeTab, setActiveTab] = useState<'schedule' | 'book'>(initialTab);
  const [selectedDate, setSelectedDate] = useState<string>(getNextWeekdayISO);
  const [openSlots, setOpenSlots] = useState<OpenSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<OpenSlot | null>(null);
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSelectedSlot(null);
    setPurpose('');
    setImgFailed(false);
  }, [faculty?.id, faculty?.avatarUrl, initialTab]);

  useEffect(() => {
    if (!faculty || activeTab !== 'book') return;
    let cancelled = false;
    setSlotsLoading(true);
    setErrorMsg(null);
    setSelectedSlot(null);

    apiFetch<{ date: string; slots: OpenSlot[] }>(
      `/api/faculty/${faculty.id}/slots?date=${encodeURIComponent(selectedDate)}`
    )
      .then((res) => {
        if (!cancelled) {
          setOpenSlots(res.slots);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Failed to load open slots'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [faculty, activeTab, selectedDate, apiFetch]);

  if (!faculty) return null;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setErrorMsg('Please select an available time slot.');
      return;
    }
    if (purpose.trim().length < 5) {
      setErrorMsg('Please describe the meeting purpose (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          facultyId: faculty.id,
          appointmentDate: selectedDate,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          purpose: purpose.trim(),
        }),
      });
      setSuccessMsg(
        `Appointment request sent for ${selectedDate} (${selectedSlot.startTime}–${selectedSlot.endTime}).`
      );
      setSelectedSlot(null);
      setPurpose('');
      onAppointmentBooked();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to book appointment'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
          <div className="flex items-center gap-4 min-w-0">
            {faculty.avatarUrl && !imgFailed ? (
              <img
                src={faculty.avatarUrl}
                alt={faculty.fullName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-14 h-14 rounded-xl object-cover object-top border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-[#0F2544] text-white font-display font-bold text-base flex items-center justify-center shrink-0">
                {faculty.fullName.slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display font-bold text-lg text-slate-900">
                  {faculty.fullName}
                </h2>
                <StatusIndicator status={faculty.availability.status} />
              </div>
              <p className="text-xs text-slate-600">
                {faculty.designation} · {faculty.department.name} ·{' '}
                <span className="font-mono">{faculty.facultyCode}</span>
              </p>
              <LocationTruthLabel
                scheduledLabel={faculty.availability.scheduledLocationLabel}
                isVerified={faculty.availability.verifiedPresence.isVerified}
                verifiedAt={faculty.availability.verifiedPresence.verifiedAt}
                verifiedNote={faculty.availability.verifiedPresence.note}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLocateOnMap(faculty);
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5" />
              Locate Office
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                activeTab === 'schedule'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar className="w-4 h-4" />
              Schedule & Profile
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('book')}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                activeTab === 'book'
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Clock className="w-4 h-4" />
              Request Appointment
            </button>
          </div>

          <span className="text-xs text-slate-500 font-mono tabular-nums pb-3 hidden sm:inline">
            Status updated {formatRelativeTime(faculty.availability.lastUpdated)}
          </span>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {activeTab === 'schedule' ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="text-slate-500">Current Activity</span>
                  <p className="font-medium text-slate-900 text-sm">
                    {faculty.availability.detail}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="text-slate-500">Assigned Office</span>
                  <p className="font-medium text-slate-900 text-sm">
                    {faculty.officeClassroom
                      ? `${faculty.officeClassroom.code} · ${faculty.officeClassroom.buildingName} (Floor ${faculty.officeClassroom.floor})`
                      : 'Unassigned'}
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <span className="text-slate-500">Subjects Taught</span>
                  <p className="font-medium text-slate-900 text-sm">
                    {faculty.subjects.join(', ') || 'General Advising'}
                  </p>
                </div>
              </div>

              {faculty.bio && (
                <p className="text-sm text-slate-600 leading-relaxed">
                  {faculty.bio}
                </p>
              )}

              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900 mb-3">
                  Weekly Teaching & Consultation Timetable
                </h3>
                <TimetableGrid slots={faculty.timetable} mode="weekly" />
              </div>
            </>
          ) : (
            <form onSubmit={handleBook} className="space-y-5">
              {successMsg && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-sm text-emerald-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Date (Mon–Fri)
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    min={formatLocalDateISO(new Date())}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                    required
                  />
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex flex-col justify-center">
                  <span className="font-medium text-slate-800">
                    PESCE Session Windows Active
                  </span>
                  <span>
                    Morning 09:30–13:45 · Afternoon 14:45–16:45 (Lunch 13:45–14:45, lectures &amp; bookings excluded).
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Available 30-Minute Slots
                </label>

                {slotsLoading ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-10 rounded-lg bg-slate-100 animate-pulse"
                      />
                    ))}
                  </div>
                ) : openSlots.length === 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                    No open slots available on {selectedDate}. Try another weekday.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                    {openSlots.map((slot) => {
                      const active =
                        selectedSlot?.startTime === slot.startTime;
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={`px-3 py-2 text-xs font-mono tabular-nums rounded-lg border transition-colors text-left ${
                            active
                              ? 'bg-teal-600 text-white border-teal-600'
                              : slot.isConsultation
                                ? 'bg-teal-50/70 text-teal-900 border-teal-200 hover:border-teal-400'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="font-medium">
                            {slot.startTime}–{slot.endTime}
                          </div>
                          {slot.isConsultation && (
                            <div
                              className={`text-[10px] font-sans ${
                                active ? 'text-teal-100' : 'text-teal-700'
                              }`}
                            >
                              Office Hours
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Meeting Purpose
                </label>
                <textarea
                  rows={3}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g., Clarify lab assignment requirements, thesis advising, or project architecture review..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedSlot}
                  className="px-5 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
                >
                  {submitting ? 'Submitting Request...' : 'Submit Appointment Request'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
