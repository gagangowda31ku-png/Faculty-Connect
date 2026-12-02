import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  FileUp,
  GraduationCap,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  AdminOverviewData,
  AppointmentRecord,
  Classroom,
  Department,
  FacultyMember,
  UserRole,
} from '../types/index.ts';
import { STATUS_CONFIG } from './StatusIndicator.tsx';
import { TimetableGrid } from './TimetableGrid.tsx';

interface AdminDashboardProps {
  faculty: FacultyMember[];
  departments: Department[];
  classrooms: Classroom[];
  appointments: AppointmentRecord[];
  onRefreshAll: () => void;
}

type AdminTab = 'overview' | 'people' | 'spaces' | 'timetables';

const PESCE_BUILDINGS = [
  'P. Malliah Block',
  'Computer Science Block',
  'Artificial Intelligence Block',
  'EC Engineering Block',
  'Electrical Engineering Block',
  'VLSI Block',
  'Mechanical Department Block',
  'Civil Block',
  'Golden Jubilee Block',
];

const SAMPLE_CSV = `PESCE-CSDS-001,1,09:30,10:30,Big Data Analytics Seminar,P24CD509,lecture,PMB-101
PESCE-AIML-003,3,14:45,15:45,Deep Learning Advising,P24AI-OH,consultation,AI-301`;

const BUILDING_COORDS: Record<string, { x: number; y: number }> = {
  'P. Malliah Block': { x: 170, y: 145 },
  'Computer Science Block': { x: 480, y: 145 },
  'Artificial Intelligence Block': { x: 790, y: 145 },
  'EC Engineering Block': { x: 170, y: 350 },
  'Electrical Engineering Block': { x: 480, y: 350 },
  'VLSI Block': { x: 790, y: 350 },
  'Mechanical Department Block': { x: 170, y: 555 },
  'Civil Block': { x: 480, y: 555 },
  'Golden Jubilee Block': { x: 790, y: 555 },
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  faculty,
  departments,
  classrooms,
  appointments,
  onRefreshAll,
}) => {
  const { apiFetch } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Forms: Department
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [deptBuilding, setDeptBuilding] = useState('P. Malliah Block');

  // Forms: Classroom
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState('classroom');
  const [roomBuilding, setRoomBuilding] = useState('P. Malliah Block');
  const [roomFloor, setRoomFloor] = useState('1');
  const [roomCapacity, setRoomCapacity] = useState('40');
  const [roomDeptId, setRoomDeptId] = useState('');

  // Forms: Faculty
  const [facCode, setFacCode] = useState('');
  const [facName, setFacName] = useState('');
  const [facEmail, setFacEmail] = useState('');
  const [facDesig, setFacDesig] = useState('Assistant Professor');
  const [facDeptId, setFacDeptId] = useState('');
  const [facOfficeId, setFacOfficeId] = useState('');
  const [facSubjects, setFacSubjects] = useState('');

  // Forms: Timetable & Bulk CSV
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>('');
  const [ttDow, setTtDow] = useState('1');
  const [ttStart, setTtStart] = useState('09:30');
  const [ttEnd, setTtEnd] = useState('10:30');
  const [ttSubject, setTtSubject] = useState('');
  const [ttCourseCode, setTtCourseCode] = useState('');
  const [ttSessionType, setTtSessionType] = useState('lecture');
  const [ttRoomId, setTtRoomId] = useState('');
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [apptFilter, setApptFilter] = useState('all');

  const fetchOverview = async () => {
    setLoadingOverview(true);
    try {
      const data = await apiFetch<AdminOverviewData>('/api/admin/overview');
      setOverview(data);
    } catch (err) {
      setBannerMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load analytics',
      });
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [faculty.length, departments.length, classrooms.length, appointments.length]);

  useEffect(() => {
    if (!selectedFacultyId && faculty.length > 0) {
      setSelectedFacultyId(String(faculty[0].id));
    }
    if (!facDeptId && departments.length > 0) {
      setFacDeptId(String(departments[0].id));
    }
    if (!roomDeptId && departments.length > 0) {
      setRoomDeptId(String(departments[0].id));
    }
  }, [faculty, departments]);

  const notifyResult = (text: string, type: 'ok' | 'err' = 'ok') => {
    setBannerMsg({ type, text });
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({
          code: deptCode,
          name: deptName,
          buildingName: deptBuilding,
        }),
      });
      setDeptCode('');
      setDeptName('');
      notifyResult('Department added.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to add department',
        'err'
      );
    }
  };

  const handleDeleteDept = async (id: number) => {
    try {
      await apiFetch(`/api/admin/departments/${id}`, { method: 'DELETE' });
      notifyResult('Department removed.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to remove department',
        'err'
      );
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/classrooms', {
        method: 'POST',
        body: JSON.stringify({
          code: roomCode,
          name: roomName,
          type: roomType,
          buildingName: roomBuilding,
          floor: Number(roomFloor),
          capacity: Number(roomCapacity),
          departmentId: roomDeptId ? Number(roomDeptId) : null,
          mapX: BUILDING_COORDS[roomBuilding]?.x ?? 480,
          mapY: BUILDING_COORDS[roomBuilding]?.y ?? 350,
        }),
      });
      setRoomCode('');
      setRoomName('');
      notifyResult('Classroom/space added.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to add room',
        'err'
      );
    }
  };

  const handleDeleteRoom = async (id: number) => {
    try {
      await apiFetch(`/api/admin/classrooms/${id}`, { method: 'DELETE' });
      notifyResult('Room removed.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to remove room',
        'err'
      );
    }
  };

  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/faculty', {
        method: 'POST',
        body: JSON.stringify({
          facultyCode: facCode,
          fullName: facName,
          email: facEmail,
          designation: facDesig,
          departmentId: Number(facDeptId),
          officeClassroomId: facOfficeId ? Number(facOfficeId) : null,
          subjects: facSubjects,
        }),
      });
      setFacCode('');
      setFacName('');
      setFacEmail('');
      setFacSubjects('');
      notifyResult('Faculty profile created.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to add faculty',
        'err'
      );
    }
  };

  const handleDeleteFaculty = async (id: number) => {
    try {
      await apiFetch(`/api/admin/faculty/${id}`, { method: 'DELETE' });
      notifyResult('Faculty profile removed.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to remove faculty',
        'err'
      );
    }
  };

  const handleRoleChange = async (userId: number, role: UserRole) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      notifyResult('User role updated.');
      fetchOverview();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to update role',
        'err'
      );
    }
  };

  const handleMentorAssign = async (
    userId: number,
    mentorFacultyId: string
  ) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({
          mentorFacultyId: mentorFacultyId ? Number(mentorFacultyId) : null,
        }),
      });
      notifyResult('Faculty proctor assignment updated.');
      fetchOverview();
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to assign mentor',
        'err'
      );
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/timetables', {
        method: 'POST',
        body: JSON.stringify({
          facultyId: Number(selectedFacultyId),
          dayOfWeek: Number(ttDow),
          startTime: ttStart,
          endTime: ttEnd,
          subject: ttSubject,
          courseCode: ttCourseCode,
          sessionType: ttSessionType,
          classroomId: ttRoomId ? Number(ttRoomId) : null,
        }),
      });
      setTtSubject('');
      setTtCourseCode('');
      notifyResult('Timetable slot added.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to add timetable slot',
        'err'
      );
    }
  };

  const handleDeleteTimetableSlot = async (slotId: number) => {
    try {
      await apiFetch(`/api/admin/timetables/${slotId}`, { method: 'DELETE' });
      notifyResult('Timetable slot deleted.');
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to delete slot',
        'err'
      );
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const rows = lines.map((line) => {
      const [
        facultyCode,
        dayOfWeek,
        startTime,
        endTime,
        subject,
        courseCode,
        sessionType,
        classroomCode,
      ] = line.split(',').map((s) => s.trim());
      return {
        facultyCode,
        dayOfWeek: Number(dayOfWeek),
        startTime,
        endTime,
        subject,
        courseCode,
        sessionType,
        classroomCode,
      };
    });

    try {
      const res = await apiFetch<{ importedCount: number }>(
        '/api/admin/timetables/bulk',
        {
          method: 'POST',
          body: JSON.stringify({ rows }),
        }
      );
      notifyResult(`Imported ${res.importedCount} timetable slots.`);
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Bulk import failed',
        'err'
      );
    }
  };

  const handleAdminApptAction = async (
    id: number,
    action: 'approve' | 'reject' | 'cancel'
  ) => {
    try {
      await apiFetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      notifyResult(`Appointment ${action}d.`);
      onRefreshAll();
    } catch (err) {
      notifyResult(
        err instanceof Error ? err.message : 'Failed to update appointment',
        'err'
      );
    }
  };

  const selectedFaculty = faculty.find(
    (f) => String(f.id) === selectedFacultyId
  );

  const filteredAppointments = appointments.filter((a) =>
    apptFilter === 'all' ? true : a.status === apptFilter
  );

  const totalFacCount = Math.max(
    1,
    overview?.totals.faculty || faculty.length || 1
  );

  return (
    <div className="space-y-6">
      {/* Admin KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Students</p>
            <p className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums mt-1">
              {overview?.totals.students ?? 0}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#0F2544] flex items-center justify-center">
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Faculty</p>
            <p className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums mt-1">
              {overview?.totals.faculty ?? faculty.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Total Departments
            </p>
            <p className="text-2xl font-display font-bold text-slate-900 font-mono tabular-nums mt-1">
              {overview?.totals.departments ?? departments.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-slate-100 text-[#0F2544] flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Total Appointments
            </p>
            <p className="text-2xl font-display font-bold text-teal-700 font-mono tabular-nums mt-1">
              {overview?.appointmentStats.total ?? appointments.length}
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {[
            { id: 'overview', label: 'Analytics & Appointments' },
            { id: 'timetables', label: 'Timetable Manager' },
            { id: 'people', label: 'Faculty & Users' },
            { id: 'spaces', label: 'Departments & Rooms' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminTab)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-[#0F2544] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {bannerMsg && (
          <div
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border ${
              bannerMsg.type === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {bannerMsg.text}
          </div>
        )}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Faculty Availability Statistics Chart */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    Faculty Availability Statistics
                  </h3>
                  <p className="text-xs text-slate-500">
                    Live distribution across schedule and manual overrides
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {totalFacCount} total
                </span>
              </div>

              {loadingOverview || !overview ? (
                <div className="h-36 bg-slate-100 rounded-lg animate-pulse" />
              ) : (
                <div className="space-y-3">
                  {overview.availabilityBreakdown.map((item) => {
                    const cfg = STATUS_CONFIG[item.key];
                    const pct = Math.round((item.count / totalFacCount) * 100);
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">
                            {item.status}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: cfg.barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Department Load Chart */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-semibold text-sm text-slate-900">
                    Department Staffing & Space Allocation
                  </h3>
                  <p className="text-xs text-slate-500">
                    Available vs. total faculty per academic department
                  </p>
                </div>
              </div>

              {loadingOverview || !overview ? (
                <div className="h-36 bg-slate-100 rounded-lg animate-pulse" />
              ) : (
                <div className="space-y-3">
                  {overview.departmentStats.map((d) => {
                    const maxFac = Math.max(
                      1,
                      ...overview.departmentStats.map((x) => x.facultyCount)
                    );
                    const totalPct = Math.round(
                      (d.facultyCount / maxFac) * 100
                    );
                    const availPct = Math.round(
                      (d.availableCount / maxFac) * 100
                    );
                    return (
                      <div key={d.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {d.code} · {d.buildingName}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {d.availableCount}/{d.facultyCount} open ·{' '}
                            {d.roomCount} rooms
                          </span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded-full relative overflow-hidden">
                          <div
                            className="h-full bg-[#0F2544]/25 rounded-full"
                            style={{ width: `${totalPct}%` }}
                          />
                          <div
                            className="h-full bg-teal-600 rounded-full absolute top-0 left-0"
                            style={{ width: `${availPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Appointment Monitoring Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  Campus Appointment Monitoring
                </h3>
                <p className="text-xs text-slate-500">
                  Real-time audit log of student consultation requests
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {['all', 'pending', 'approved', 'rescheduled', 'rejected'].map(
                  (s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setApptFilter(s)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 ${
                        apptFilter === s
                          ? 'bg-white text-[#0F2544] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                    <th className="py-2.5 px-4">Date & Time</th>
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-4">Faculty</th>
                    <th className="py-2.5 px-4">Purpose</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAppointments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center text-slate-500"
                      >
                        No appointments match this status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAppointments.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {a.appointmentDate} · {a.startTime}–{a.endTime}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {a.student?.fullName || 'Student'}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {a.faculty?.fullName || 'Faculty'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                          {a.purpose}
                        </td>
                        <td className="py-3 px-4 capitalize font-medium text-slate-800">
                          {a.status}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {a.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAdminApptAction(a.id, 'approve')
                                }
                                className="text-emerald-700 hover:underline font-medium"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAdminApptAction(a.id, 'reject')
                                }
                                className="text-red-700 hover:underline font-medium"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {a.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminApptAction(a.id, 'cancel')
                              }
                              className="text-slate-500 hover:text-red-600 font-medium"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'timetables' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Add Single Timetable Entry */}
            <form
              onSubmit={handleAddTimetableSlot}
              className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div>
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  Assign Weekly Timetable Slot
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  PESCE Session Hours — Morning: 09:30–13:45 · Lunch: 13:45–14:45 · Afternoon: 14:45–16:45
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Faculty Member
                  </label>
                  <select
                    value={selectedFacultyId}
                    onChange={(e) => setSelectedFacultyId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {faculty.map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.fullName} ({f.facultyCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Weekday
                  </label>
                  <select
                    value={ttDow}
                    onChange={(e) => setTtDow(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="1">Monday</option>
                    <option value="2">Tuesday</option>
                    <option value="3">Wednesday</option>
                    <option value="4">Thursday</option>
                    <option value="5">Friday</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Session Type
                  </label>
                  <select
                    value={ttSessionType}
                    onChange={(e) => setTtSessionType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="lecture">Lecture</option>
                    <option value="lab">Lab Session</option>
                    <option value="consultation">Consultation Hours</option>
                    <option value="free">Free Period</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={ttStart}
                    onChange={(e) => setTtStart(e.target.value)}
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
                    value={ttEnd}
                    onChange={(e) => setTtEnd(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subject Name
                  </label>
                  <input
                    type="text"
                    value={ttSubject}
                    onChange={(e) => setTtSubject(e.target.value)}
                    placeholder="e.g., Operating Systems"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Course Code & Room
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={ttCourseCode}
                      onChange={(e) => setTtCourseCode(e.target.value)}
                      placeholder="CS-301"
                      className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                    />
                    <select
                      value={ttRoomId}
                      onChange={(e) => setTtRoomId(e.target.value)}
                      className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                    >
                      <option value="">Default Office</option>
                      {classrooms.map((r) => (
                        <option key={r.id} value={String(r.id)}>
                          {r.code}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Timetable Slot
              </button>
            </form>

            {/* Bulk CSV Schedule Upload */}
            <form
              onSubmit={handleBulkImport}
              className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  Bulk Upload Timetable (CSV)
                </h3>
                <FileUp className="w-4 h-4 text-teal-600" />
              </div>
              <p className="text-xs text-slate-500 font-mono">
                Format: facultyCode,day(1-5),HH:MM,HH:MM,subject,courseCode,type,roomCode
              </p>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2544] hover:bg-[#16335B] rounded-lg"
              >
                Import Timetable Rows
              </button>
            </form>
          </div>

          {selectedFaculty && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-sm text-slate-900">
                  Schedule Preview — {selectedFaculty.fullName} (
                  {selectedFaculty.facultyCode})
                </h3>
                <span className="text-xs text-slate-500">
                  Click the trash icon on any slot to remove it.
                </span>
              </div>
              <TimetableGrid
                slots={selectedFaculty.timetable}
                mode="weekly"
                onDeleteSlot={handleDeleteTimetableSlot}
              />
            </div>
          )}
        </div>
      )}

      {tab === 'people' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Add Faculty Member
            </h3>
            <form onSubmit={handleCreateFaculty} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={facCode}
                  onChange={(e) => setFacCode(e.target.value)}
                  placeholder="Faculty ID (FAC-CSE-120)"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  required
                />
                <input
                  type="text"
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="Full Name"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="email"
                  value={facEmail}
                  onChange={(e) => setFacEmail(e.target.value)}
                  placeholder="University Email"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
                <input
                  type="text"
                  value={facDesig}
                  onChange={(e) => setFacDesig(e.target.value)}
                  placeholder="Designation"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={facDeptId}
                  onChange={(e) => setFacDeptId(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={facOfficeId}
                  onChange={(e) => setFacOfficeId(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="">Assign Office Room</option>
                  {classrooms
                    .filter((r) => r.type === 'office')
                    .map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.code} ({r.buildingName})
                      </option>
                    ))}
                </select>
              </div>
              <input
                type="text"
                value={facSubjects}
                onChange={(e) => setFacSubjects(e.target.value)}
                placeholder="Subjects (comma-separated, e.g. Compilers, Algorithms)"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Create Faculty Profile
              </button>
            </form>

            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h4 className="text-xs font-semibold text-slate-700">
                Faculty Directory ({faculty.length})
              </h4>
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {faculty.map((f) => (
                  <div
                    key={f.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{f.fullName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {f.facultyCode} · {f.department.code}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteFaculty(f.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                      aria-label={`Delete ${f.fullName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display font-semibold text-sm text-slate-900">
                Registered Users & Role Assignments ({overview?.users.length ?? 0})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-4">Name</th>
                    <th className="py-2.5 px-4">USN / ID</th>
                    <th className="py-2.5 px-4">Role</th>
                    <th className="py-2.5 px-4">Assigned Faculty Proctor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.users || []).map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-slate-900">{u.fullName}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600">
                        {u.studentCode || '—'}
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(u.id, e.target.value as UserRole)
                          }
                          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                          <option value="admin">Administrator</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-4">
                        {u.role === 'student' ? (
                          <select
                            value={u.mentorFacultyId ? String(u.mentorFacultyId) : ''}
                            onChange={(e) =>
                              handleMentorAssign(u.id, e.target.value)
                            }
                            aria-label={`Assign faculty proctor for ${u.fullName}`}
                            className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white max-w-[200px]"
                          >
                            <option value="">Unassigned</option>
                            {faculty.map((f) => (
                              <option key={f.id} value={String(f.id)}>
                                {f.fullName} ({f.department.code})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'spaces' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Manage Departments
            </h3>
            <form onSubmit={handleCreateDept} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="Code (BIO)"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  required
                />
                <input
                  type="text"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Department Name"
                  className="col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="flex gap-2">
                <select
                  value={deptBuilding}
                  onChange={(e) => setDeptBuilding(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  {PESCE_BUILDINGS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap"
                >
                  Add Dept
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      <span className="font-mono text-teal-700 mr-1.5">
                        {d.code}
                      </span>
                      {d.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {d.buildingName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDept(d.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    aria-label={`Delete ${d.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Manage Classrooms, Labs & Faculty Offices
            </h3>
            <form
              onSubmit={handleCreateRoom}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value)}
                placeholder="Room Code (TB-310)"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                required
              />
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room Name"
                className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                required
              />
              <select
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              >
                <option value="classroom">Classroom</option>
                <option value="laboratory">Laboratory</option>
                <option value="office">Faculty Office</option>
              </select>
              <select
                value={roomBuilding}
                onChange={(e) => setRoomBuilding(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
              >
                {PESCE_BUILDINGS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={roomFloor}
                  onChange={(e) => setRoomFloor(e.target.value)}
                  placeholder="Floor"
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={roomCapacity}
                  onChange={(e) => setRoomCapacity(e.target.value)}
                  placeholder="Cap"
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <select
                value={roomDeptId}
                onChange={(e) => setRoomDeptId(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-lg"
              >
                {departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
              >
                Add Space
              </button>
            </form>

            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Building</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classrooms.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 px-3 font-mono font-medium text-slate-900">
                        {r.code}
                      </td>
                      <td className="py-2 px-3 text-slate-700">{r.name}</td>
                      <td className="py-2 px-3 capitalize text-slate-600">
                        {r.type}
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {r.buildingName} · F{r.floor}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRoom(r.id)}
                          className="p-1 text-slate-400 hover:text-red-600"
                          aria-label={`Delete ${r.code}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
