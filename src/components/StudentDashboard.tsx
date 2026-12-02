import React from 'react';
import { Calendar, Clock, Search, Users } from 'lucide-react';
import {
  AppointmentRecord,
  AvailabilityStatus,
  Department,
  FacultyMember,
} from '../types/index.ts';
import { FacultyCard } from './FacultyCard.tsx';
import { formatRelativeTime, StatusIndicator } from './StatusIndicator.tsx';

interface StudentDashboardProps {
  faculty: FacultyMember[];
  assignedMentor: FacultyMember | null;
  stats: {
    total: number;
    available: number;
    inClass: number;
    busy: number;
    away: number;
  };
  recentlyUpdated: FacultyMember[];
  appointments: AppointmentRecord[];
  departments: Department[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  selectedDepartmentId: string;
  onDepartmentChange: (deptId: string) => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  loading: boolean;
  onSelectFaculty: (faculty: FacultyMember, tab?: 'schedule' | 'book') => void;
  onLocateOnMap: (faculty: FacultyMember) => void;
  onCancelAppointment: (id: number) => void;
}

const STATUS_TABS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Statuses' },
  { id: 'available', label: 'Available' },
  { id: 'in_class', label: 'In Class' },
  { id: 'busy', label: 'Busy' },
  { id: 'away', label: 'Away' },
];

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  faculty,
  assignedMentor,
  stats,
  recentlyUpdated,
  appointments,
  departments,
  searchQuery,
  onSearchQueryChange,
  selectedDepartmentId,
  onDepartmentChange,
  selectedStatus,
  onStatusChange,
  loading,
  onSelectFaculty,
  onLocateOnMap,
  onCancelAppointment,
}) => {
  const upcomingAppointments = appointments.filter(
    (a) => a.status === 'pending' || a.status === 'approved' || a.status === 'rescheduled'
  );

  return (
    <div className="space-y-6">
      {/* Assigned Faculty Proctor / Mentor Banner */}
      {assignedMentor && (
        <div className="bg-white border border-teal-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold text-teal-700">
                Your Assigned Faculty Proctor / Mentor
              </span>
              <StatusIndicator status={assignedMentor.availability.status} />
            </div>
            <h2 className="font-display font-bold text-base text-slate-900">
              {assignedMentor.fullName}{' '}
              <span className="text-xs font-normal text-slate-500">
                · {assignedMentor.designation} · {assignedMentor.department.name}
              </span>
            </h2>
            <p className="text-xs text-slate-600">
              {assignedMentor.availability.scheduledLocationLabel} ·{' '}
              {assignedMentor.availability.detail}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectFaculty(assignedMentor, 'schedule')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              View Schedule
            </button>
            <button
              type="button"
              onClick={() => onLocateOnMap(assignedMentor)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              Locate Office
            </button>
            <button
              type="button"
              onClick={() => onSelectFaculty(assignedMentor, 'book')}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
            >
              Book Proctor Meeting
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Total Faculty Members
            </p>
            <p className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums mt-1">
              {stats.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#0F2544] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Currently Available
            </p>
            <p className="text-2xl font-display font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {stats.available}
            </p>
          </div>
          <StatusIndicator status="available" compact />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Currently In Class
            </p>
            <p className="text-2xl font-display font-bold text-blue-700 font-mono tabular-nums mt-1">
              {stats.inClass}
            </p>
          </div>
          <StatusIndicator status="in_class" compact />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Upcoming Appointments
            </p>
            <p className="text-2xl font-display font-bold text-teal-700 font-mono tabular-nums mt-1">
              {upcomingAppointments.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Intelligent Search & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search by faculty name, department, subject, or faculty ID..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="md:col-span-5">
            <select
              value={selectedDepartmentId}
              onChange={(e) => onDepartmentChange(e.target.value)}
              aria-label="Filter by department"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-500"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusChange(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedStatus === tab.id
                    ? 'bg-white text-[#0F2544] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {faculty.length} faculty members
          </span>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white border border-slate-200 rounded-xl p-5 h-56 animate-pulse"
                />
              ))}
            </div>
          ) : faculty.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">
                No faculty members match your current filters
              </p>
              <p className="text-xs text-slate-500">
                Try clearing the search query or selecting another department or
                availability status.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  onDepartmentChange('');
                  onStatusChange('all');
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Reset Search Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faculty.map((member) => (
                <FacultyCard
                  key={member.id}
                  faculty={member}
                  onSelectFaculty={onSelectFaculty}
                  onLocateOnMap={onLocateOnMap}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Side Rail: Upcoming Appointments & Recently Updated */}
        <aside className="xl:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                Your Upcoming Appointments
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {upcomingAppointments.length}
              </span>
            </div>

            {upcomingAppointments.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No upcoming appointments yet. Click &ldquo;Book Slot&rdquo; on any
                faculty card to request a meeting.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingAppointments.slice(0, 5).map((appt) => (
                  <div key={appt.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {appt.faculty?.fullName || 'Faculty Member'}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500">
                          {appt.appointmentDate} · {appt.startTime}–{appt.endTime}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-medium capitalize ${
                          appt.status === 'approved'
                            ? 'text-emerald-700'
                            : appt.status === 'rescheduled'
                              ? 'text-blue-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {appt.purpose}
                    </p>
                    {appt.facultyNote && (
                      <p className="text-[11px] text-teal-700">
                        Note: {appt.facultyNote}
                      </p>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onCancelAppointment(appt.id)}
                        className="text-[11px] text-slate-500 hover:text-red-600 font-medium"
                      >
                        Cancel Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                Recently Updated Availability
              </h3>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>

            <div className="divide-y divide-slate-100">
              {recentlyUpdated.map((fac) => (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => onSelectFaculty(fac, 'schedule')}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 hover:bg-slate-50/70 rounded-lg px-1 -mx-1 transition-colors flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {fac.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {fac.department.code} · {fac.availability.detail}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
                      {formatRelativeTime(fac.availability.lastUpdated)}
                    </p>
                  </div>
                  <StatusIndicator
                    status={fac.availability.status as AvailabilityStatus}
                    compact
                  />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
