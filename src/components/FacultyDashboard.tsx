import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  AppointmentRecord,
  AvailabilityStatus,
  Classroom,
  FacultyMember,
} from '../types/index.ts';
import { formatRelativeTime, StatusIndicator } from './StatusIndicator.tsx';
import { TimetableGrid } from './TimetableGrid.tsx';

interface FacultyDashboardProps {
  facultyProfile: FacultyMember | null;
  appointments: AppointmentRecord[];
  classrooms: Classroom[];
  onRefresh: () => void;
}

const OVERRIDE_OPTIONS: Array<{
  status: AvailabilityStatus;
  label: string;
  desc: string;
}> = [
  { status: 'available', label: 'Available', desc: 'Open for student walk-ins' },
  { status: 'busy', label: 'Busy', desc: 'In meeting or focused work' },
  { status: 'away', label: 'Away', desc: 'Stepped out of office' },
  { status: 'in_class', label: 'In Class', desc: 'Teaching lecture or lab' },
];

export const FacultyDashboard: React.FC<FacultyDashboardProps> = ({
  facultyProfile,
  appointments,
  classrooms,
  onRefresh,
}) => {
  const { apiFetch } = useAuth();
  const [note, setNote] = useState('');
  const [verifyPresence, setVerifyPresence] = useState(
    facultyProfile?.availability.verifiedPresence.isVerified || false
  );
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  useEffect(() => {
    setVerifyPresence(
      facultyProfile?.availability.verifiedPresence.isVerified || false
    );
    setNote('');
    setStatusFeedback(null);
  }, [facultyProfile?.id]);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] =
    useState<AppointmentRecord | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedStart, setReschedStart] = useState('');
  const [reschedEnd, setReschedEnd] = useState('');
  const [reschedNote, setReschedNote] = useState('');
  const [apptActionLoading, setApptActionLoading] = useState<number | null>(
    null
  );
  const [apptError, setApptError] = useState<string | null>(null);

  // Add personal schedule/consultation slot state
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [slotDow, setSlotDow] = useState('1');
  const [slotStart, setSlotStart] = useState('14:45');
  const [slotEnd, setSlotEnd] = useState('15:45');
  const [slotSubject, setSlotSubject] = useState('Student Consultation Hours');
  const [slotCode, setSlotCode] = useState('OH');
  const [slotType, setSlotType] = useState('consultation');
  const [slotRoomId, setSlotRoomId] = useState('');
  const [addingSlot, setAddingSlot] = useState(false);
  const [deletingSlotId, setDeletingSlotId] = useState<number | null>(null);

  if (!facultyProfile) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        <h3 className="font-display font-semibold text-base text-slate-900">
          No Faculty Profile Linked
        </h3>
        <p className="text-sm text-slate-600">
          Ask an administrator to link your account to a faculty profile or
          select a profile from the role switcher.
        </p>
      </div>
    );
  }

  const todayDow = new Date().getDay();
  const todaysSlots = facultyProfile.timetable
    .filter((s) => s.dayOfWeek === todayDow)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const pendingRequests = appointments.filter((a) => a.status === 'pending');
  const activeUpcoming = appointments.filter(
    (a) => a.status === 'approved' || a.status === 'rescheduled'
  );

  const handleSetStatus = async (status: AvailabilityStatus) => {
    setUpdatingStatus(true);
    setStatusFeedback(null);
    try {
      await apiFetch('/api/faculty/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          note: note.trim(),
          isLocationVerified: verifyPresence,
          facultyIdOverride: facultyProfile.id,
        }),
      });
      setStatusFeedback(`Availability updated to ${status.replace('_', ' ')}.`);
      onRefresh();
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Failed to update status'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleClearOverride = async () => {
    setUpdatingStatus(true);
    setStatusFeedback(null);
    try {
      await apiFetch('/api/faculty/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({
          clearOverride: true,
          isLocationVerified: verifyPresence,
          facultyIdOverride: facultyProfile.id,
        }),
      });
      setStatusFeedback('Switched back to timetable-based automatic status.');
      onRefresh();
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Failed to reset status'
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAppointmentDecision = async (
    id: number,
    action: 'approve' | 'reject'
  ) => {
    setApptActionLoading(id);
    setApptError(null);
    try {
      await apiFetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      onRefresh();
    } catch (err) {
      setApptError(
        err instanceof Error ? err.message : 'Failed to update request'
      );
    } finally {
      setApptActionLoading(null);
    }
  };

  const openReschedule = (appt: AppointmentRecord) => {
    setRescheduleTarget(appt);
    setReschedDate(appt.appointmentDate);
    setReschedStart(appt.startTime);
    setReschedEnd(appt.endTime);
    setReschedNote(appt.facultyNote || '');
    setApptError(null);
  };

  const submitReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setApptActionLoading(rescheduleTarget.id);
    setApptError(null);
    try {
      await apiFetch(`/api/appointments/${rescheduleTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          action: 'reschedule',
          appointmentDate: reschedDate,
          startTime: reschedStart,
          endTime: reschedEnd,
          facultyNote: reschedNote,
        }),
      });
      setRescheduleTarget(null);
      onRefresh();
    } catch (err) {
      setApptError(
        err instanceof Error ? err.message : 'Failed to reschedule'
      );
    } finally {
      setApptActionLoading(null);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingSlot(true);
    try {
      await apiFetch('/api/faculty/me/timetable', {
        method: 'POST',
        body: JSON.stringify({
          dayOfWeek: Number(slotDow),
          startTime: slotStart,
          endTime: slotEnd,
          subject: slotSubject,
          courseCode: slotCode,
          sessionType: slotType,
          classroomId: slotRoomId ? Number(slotRoomId) : null,
          facultyIdOverride: facultyProfile.id,
        }),
      });
      setShowAddSlot(false);
      onRefresh();
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Failed to add schedule slot'
      );
    } finally {
      setAddingSlot(false);
    }
  };

  const handleDeleteSlot = async (slotId: number) => {
    setDeletingSlotId(slotId);
    try {
      await apiFetch(`/api/faculty/me/timetable/${slotId}`, {
        method: 'DELETE',
      });
      onRefresh();
    } catch (err) {
      setStatusFeedback(
        err instanceof Error ? err.message : 'Failed to remove schedule slot'
      );
    } finally {
      setDeletingSlotId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Current Availability
            </span>
            <StatusIndicator status={facultyProfile.availability.status} />
          </div>
          <p className="text-sm font-medium text-slate-900">
            {facultyProfile.availability.detail}
          </p>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            Updated {formatRelativeTime(facultyProfile.availability.lastUpdated)} ·{' '}
            {facultyProfile.availability.hasActiveOverride
              ? 'Manual Override'
              : 'Schedule Calculated'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <span className="text-xs font-medium text-slate-500">
            Next Available Time Slot
          </span>
          <p className="text-lg font-display font-bold text-teal-700 font-mono tabular-nums">
            {facultyProfile.availability.nextAvailableSlot?.label ||
              'Check timetable'}
          </p>
          <p className="text-xs text-slate-500">
            Office:{' '}
            {facultyProfile.officeClassroom
              ? `${facultyProfile.officeClassroom.code} (${facultyProfile.officeClassroom.buildingName})`
              : 'Unassigned'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5">
          <span className="text-xs font-medium text-slate-500">
            Pending Appointment Requests
          </span>
          <p className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums">
            {pendingRequests.length}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            {activeUpcoming.length} approved/scheduled meetings
          </p>
        </div>
      </div>

      {/* Availability Override Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Manage Live Availability
            </h2>
            <p className="text-xs text-slate-500">
              Override timetable calculation when your real-time availability
              differs from your scheduled routine.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearOverride}
            disabled={updatingStatus}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Use Schedule Auto-Status
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {OVERRIDE_OPTIONS.map((opt) => {
            const isCurrent =
              facultyProfile.availability.status === opt.status &&
              facultyProfile.availability.hasActiveOverride;
            return (
              <button
                key={opt.status}
                type="button"
                disabled={updatingStatus}
                onClick={() => handleSetStatus(opt.status)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  isCurrent
                    ? 'border-teal-600 bg-teal-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <StatusIndicator status={opt.status} compact />
                  {isCurrent && (
                    <span className="text-[11px] font-medium text-teal-700">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-1">
          <div className="md:col-span-7">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional status note (e.g., Available in TB-302 until 16:00)"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <label className="md:col-span-5 flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyPresence}
              onChange={(e) => setVerifyPresence(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
            <span>Verify I am physically present at my assigned office</span>
          </label>
        </div>

        {statusFeedback && (
          <p className="text-xs font-medium text-teal-700">{statusFeedback}</p>
        )}
      </div>

      {/* Today's Timetable & Pending Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Today&apos;s Timetable
            </h3>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>

          {todaysSlots.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No classes or office hours scheduled for today.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {todaysSlots.map((slot) => (
                <div key={slot.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                      {slot.startTime} – {slot.endTime}
                    </span>
                    <span className="text-[11px] capitalize font-medium text-teal-700">
                      {slot.sessionType}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900">
                    {slot.subject}
                    {slot.courseCode ? ` · ${slot.courseCode}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {slot.classroom
                      ? `${slot.classroom.code} · ${slot.classroom.buildingName}`
                      : 'Assigned Office'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Appointment Requests & Queue
            </h3>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>

          {apptError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {apptError}
            </div>
          )}

          {appointments.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              No student appointment requests yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="py-3.5 first:pt-0 last:pb-0 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {appt.student?.fullName || 'Student'}{' '}
                        {appt.student?.studentCode && (
                          <span className="text-xs font-mono font-normal text-slate-500">
                            · {appt.student.studentCode}
                          </span>
                        )}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-600">
                        {appt.appointmentDate} · {appt.startTime}–{appt.endTime}
                      </p>
                    </div>

                    <span
                      className={`text-xs font-medium capitalize ${
                        appt.status === 'approved'
                          ? 'text-emerald-700'
                          : appt.status === 'rejected' ||
                              appt.status === 'cancelled'
                            ? 'text-red-700'
                            : appt.status === 'rescheduled'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700">{appt.purpose}</p>

                  {appt.facultyNote && (
                    <p className="text-[11px] text-slate-500">
                      Response note: {appt.facultyNote}
                    </p>
                  )}

                  {(appt.status === 'pending' || appt.status === 'rescheduled') && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={apptActionLoading === appt.id}
                        onClick={() =>
                          handleAppointmentDecision(appt.id, 'approve')
                        }
                        className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={apptActionLoading === appt.id}
                        onClick={() => openReschedule(appt)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        disabled={apptActionLoading === appt.id}
                        onClick={() =>
                          handleAppointmentDecision(appt.id, 'reject')
                        }
                        className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Assigned Proctor / Mentee Students */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Assigned Proctor / Mentee Students (
              {facultyProfile.assignedStudents?.length || 0})
            </h3>
            <p className="text-xs text-slate-500">
              Students assigned to {facultyProfile.fullName} for academic advising
              and fortnightly proctor reviews.
            </p>
          </div>
        </div>

        {!facultyProfile.assignedStudents ||
        facultyProfile.assignedStudents.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            No students currently assigned. Administrators can assign student
            mentees in the Admin Console.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {facultyProfile.assignedStudents.map((stu) => (
              <div
                key={stu.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-0.5"
              >
                <p className="font-semibold text-slate-900">{stu.fullName}</p>
                <p className="font-mono text-teal-700">
                  {stu.studentCode || 'USN Unassigned'}
                </p>
                <p className="text-slate-500 truncate">{stu.email}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Weekly Schedule & Consultation Hours Management */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900">
              Weekly Schedule & Consultation Hours
            </h3>
            <p className="text-xs text-slate-500">
              Add consultation hours or manage your weekly teaching slots (Morning: 09:30–13:45 · Lunch: 13:45–14:45 · Afternoon: 14:45–16:45).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddSlot((v) => !v)}
            className="px-3.5 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Schedule Slot
          </button>
        </div>

        {showAddSlot && (
          <form
            onSubmit={handleAddSlot}
            className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Weekday
              </label>
              <select
                value={slotDow}
                onChange={(e) => setSlotDow(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="1">Monday</option>
                <option value="2">Tuesday</option>
                <option value="3">Wednesday</option>
                <option value="4">Thursday</option>
                <option value="5">Friday</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Start
              </label>
              <input
                type="time"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                End
              </label>
              <input
                type="time"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Type
              </label>
              <select
                value={slotType}
                onChange={(e) => setSlotType(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="consultation">Consultation</option>
                <option value="free">Free Period</option>
                <option value="lecture">Lecture</option>
                <option value="lab">Lab Session</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Subject / Title
              </label>
              <input
                type="text"
                value={slotSubject}
                onChange={(e) => setSlotSubject(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={slotRoomId}
                onChange={(e) => setSlotRoomId(e.target.value)}
                aria-label="Room"
                className="w-full px-2 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="">Assigned Office</option>
                {classrooms.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.code}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={addingSlot}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F2544] hover:bg-[#16335B] rounded-lg whitespace-nowrap shrink-0"
              >
                {addingSlot ? 'Saving' : 'Save'}
              </button>
            </div>
          </form>
        )}

        <TimetableGrid
          slots={facultyProfile.timetable}
          mode="weekly"
          onDeleteSlot={handleDeleteSlot}
          deletingId={deletingSlotId}
        />
      </div>

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitReschedule}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-base text-slate-900">
                Reschedule Appointment
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Propose a new time for{' '}
              <strong>{rescheduleTarget.student?.fullName}</strong>.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Date
                </label>
                <input
                  type="date"
                  value={reschedDate}
                  onChange={(e) => setReschedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={reschedStart}
                    onChange={(e) => setReschedStart(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={reschedEnd}
                    onChange={(e) => setReschedEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Note for Student
                </label>
                <textarea
                  rows={2}
                  value={reschedNote}
                  onChange={(e) => setReschedNote(e.target.value)}
                  placeholder="Optional reason or room instruction..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={apptActionLoading === rescheduleTarget.id}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Confirm Reschedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
