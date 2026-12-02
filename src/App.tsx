import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import {
  AppointmentRecord,
  Classroom,
  FacultyMember,
  NotificationItem,
  UserRole,
} from './types/index.ts';
import { StudentDashboard } from './components/StudentDashboard.tsx';
import { FacultyDashboard } from './components/FacultyDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { CampusMapView } from './components/CampusMapView.tsx';
import { TimetableGrid } from './components/TimetableGrid.tsx';
import { FacultyDetailModal } from './components/FacultyDetailModal.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { OnboardingModal } from './components/OnboardingModal.tsx';
import { StatusIndicator } from './components/StatusIndicator.tsx';

type ActiveSection =
  | 'dashboard'
  | 'directory'
  | 'map'
  | 'timetables'
  | 'appointments';

interface ToastMessage {
  id: string;
  title: string;
  body: string;
}

const FacultyConnectWorkspace: React.FC = () => {
  const {
    firebaseUser,
    dbUser,
    facultyProfileId,
    canSwitchRoles,
    departments,
    loading,
    authError,
    signInWithGoogle,
    signOut,
    switchRole,
    apiFetch,
    subscribeRealtime,
  } = useAuth();

  const [section, setSection] = useState<ActiveSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [allFaculty, setAllFaculty] = useState<FacultyMember[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    available: 0,
    inClass: 0,
    busy: 0,
    away: 0,
  });
  const [recentlyUpdated, setRecentlyUpdated] = useState<FacultyMember[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // Filters for Student Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartmentId, setSelectedDepartmentId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Modals & Drawers
  const [modalFaculty, setModalFaculty] = useState<FacultyMember | null>(null);
  const [modalTab, setModalTab] = useState<'schedule' | 'book'>('schedule');
  const [mapFocusFacultyId, setMapFocusFacultyId] = useState<number | null>(
    null
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [selectedTimetableFacultyId, setSelectedTimetableFacultyId] =
    useState<number | null>(null);

  const pushToast = useCallback((title: string, body: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, body }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadFacultyDirectory = useCallback(async () => {
    if (!firebaseUser || !dbUser?.onboarded) return;
    const params = new URLSearchParams();
    const hasFilters =
      Boolean(searchQuery.trim()) ||
      Boolean(selectedDepartmentId) ||
      (Boolean(selectedStatus) && selectedStatus !== 'all');

    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedDepartmentId) params.set('departmentId', selectedDepartmentId);
    if (selectedStatus && selectedStatus !== 'all') {
      params.set('status', selectedStatus);
    }

    const res = await apiFetch<{
      faculty: FacultyMember[];
      stats: typeof stats;
      recentlyUpdated: FacultyMember[];
    }>(`/api/faculty?${params.toString()}`);
    setFaculty(res.faculty);
    if (!hasFilters) {
      setAllFaculty(res.faculty);
    }
    setStats(res.stats);
    setRecentlyUpdated(res.recentlyUpdated);
  }, [
    firebaseUser,
    dbUser?.onboarded,
    searchQuery,
    selectedDepartmentId,
    selectedStatus,
    apiFetch,
  ]);

  const loadAllData = useCallback(async () => {
    if (!firebaseUser || !dbUser?.onboarded) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const hasFilters =
        Boolean(searchQuery.trim()) ||
        Boolean(selectedDepartmentId) ||
        (Boolean(selectedStatus) && selectedStatus !== 'all');

      const [_, unfilteredRes, appts, rooms, notifs] = await Promise.all([
        loadFacultyDirectory(),
        hasFilters
          ? apiFetch<{ faculty: FacultyMember[] }>('/api/faculty')
          : Promise.resolve(null),
        apiFetch<AppointmentRecord[]>('/api/appointments'),
        apiFetch<Classroom[]>('/api/classrooms'),
        apiFetch<NotificationItem[]>('/api/notifications'),
      ]);
      if (unfilteredRes) {
        setAllFaculty(unfilteredRes.faculty);
      }
      setAppointments(appts);
      setClassrooms(rooms);
      setNotifications(notifs);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Failed to load campus records'
      );
    } finally {
      setDataLoading(false);
    }
  }, [
    firebaseUser,
    dbUser?.onboarded,
    searchQuery,
    selectedDepartmentId,
    selectedStatus,
    loadFacultyDirectory,
    apiFetch,
  ]);

  useEffect(() => {
    loadAllData();
  }, [dbUser?.id, dbUser?.role, dbUser?.onboarded, facultyProfileId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFacultyDirectory().catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedDepartmentId, selectedStatus]);

  useEffect(() => {
    const unsubscribe = subscribeRealtime((event) => {
      if (
        event.type === 'availability:updated' ||
        event.type === 'timetable:updated'
      ) {
        loadFacultyDirectory().catch(() => {});
      }
      if (event.type === 'appointment:updated') {
        loadAllData().catch(() => {});
      }
      if (event.type === 'notification:new') {
        const notif = event.payload as unknown as NotificationItem;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === notif.id)) return prev;
          return [notif, ...prev];
        });
        pushToast(notif.title, notif.message);
      }
    });
    return unsubscribe;
  }, [subscribeRealtime, loadFacultyDirectory, loadAllData, pushToast]);

  useEffect(() => {
    if (!selectedTimetableFacultyId && allFaculty.length > 0) {
      setSelectedTimetableFacultyId(allFaculty[0].id);
    }
  }, [allFaculty, selectedTimetableFacultyId]);

  const handleLocateOnMap = (fac: FacultyMember) => {
    setMapFocusFacultyId(fac.id);
    setSection('map');
  };

  const handleCancelAppointment = async (id: number) => {
    try {
      await apiFetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel' }),
      });
      pushToast('Appointment Cancelled', 'Your consultation request was cancelled.');
      loadAllData();
    } catch (err) {
      pushToast(
        'Action Failed',
        err instanceof Error ? err.message : 'Unable to cancel appointment'
      );
    }
  };

  const handleMarkNotificationRead = async (id: number) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }).catch(
      () => {}
    );
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await apiFetch('/api/notifications/read-all', { method: 'PATCH' }).catch(
      () => {}
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="space-y-2 text-center">
          <div className="w-8 h-8 border-2 border-[#0F2544] border-t-teal-600 rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500">Connecting to FacultyConnect...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
        <div className="lg:w-1/2 bg-[#0F2544] text-white p-8 lg:p-16 flex flex-col justify-between">
          <div>
            <span className="font-display font-bold text-xl tracking-tight text-white">
              FacultyConnect
            </span>
          </div>

          <div className="max-w-lg space-y-5 my-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
              P.E.S. College of Engineering, Mandya (PESCE)
            </p>
            <h1 className="font-display font-bold text-3xl lg:text-4xl leading-tight text-white">
              Know exactly when and where PESCE faculty are available on campus.
            </h1>
            <p className="text-sm lg:text-base text-slate-300 leading-relaxed">
              Check live faculty availability across CSE, ISE, Data Science,
              CSBS, AI &amp; ML, Robotics, ECE, EEE, VLSI, Mechanical, Civil,
              Physics, Chemistry, and Mathematics — calculated from teaching
              timetables, proctor sessions, and verified office check-ins.
            </p>
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/15 text-xs">
              <div>
                <p className="font-semibold text-teal-300">
                  Proctor &amp; Schedule Sync
                </p>
                <p className="text-slate-300 mt-1">
                  Track your assigned faculty proctor, weekly routines, and
                  real-time overrides.
                </p>
              </div>
              <div>
                <p className="font-semibold text-teal-300">
                  PESCE Campus &amp; Office Map
                </p>
                <p className="text-slate-300 mt-1">
                  Locate P. Malliah, CS, AI, EC, Electrical, VLSI, Mechanical,
                  Civil &amp; Golden Jubilee Blocks.
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            PESCE Mandya · Smart Faculty Availability & Campus Connect Platform
          </p>
        </div>

        <div className="lg:w-1/2 flex items-center justify-center p-8 lg:p-16">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 space-y-6 shadow-sm">
            <div className="space-y-1.5">
              <h2 className="font-display font-bold text-2xl text-[#0F2544]">
                Sign in to PESCE Portal
              </h2>
              <p className="text-sm text-slate-600">
                Access Student, Faculty, and Administrator dashboards with your
                Google account.
              </p>
            </div>

            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 bg-[#0F2544] hover:bg-[#16335B] text-white text-sm font-medium rounded-xl transition-colors flex items-center justify-center gap-2.5"
            >
              <span>Sign in with Google</span>
            </button>

            <p className="text-xs text-slate-500 text-center">
              Protected by Firebase Authentication and role-based access control.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (dbUser && !dbUser.onboarded) {
    return <OnboardingModal />;
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const myFacultyProfile =
    allFaculty.find((f) => f.id === facultyProfileId) ||
    allFaculty.find((f) => f.userId === dbUser?.id) ||
    null;
  const assignedMentor =
    allFaculty.find((f) => f.id === dbUser?.mentorFacultyId) || null;

  const navItems: Array<{
    id: ActiveSection;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'directory', label: 'Faculty Directory', Icon: Users },
    { id: 'map', label: 'Campus Map', Icon: Compass },
    { id: 'timetables', label: 'Timetables', Icon: Calendar },
    { id: 'appointments', label: 'Appointments', Icon: Shield },
  ];

  const sectionTitleMap: Record<ActiveSection, string> = {
    dashboard:
      dbUser?.role === 'admin'
        ? 'Administrator Console'
        : dbUser?.role === 'faculty'
          ? 'Faculty Workspace'
          : 'Student Dashboard',
    directory: 'Faculty Directory & Live Availability',
    map: 'Interactive Campus Map',
    timetables: 'Department & Faculty Timetables',
    appointments: 'Appointments & Consultation Queue',
  };

  const selectedTimetableFaculty =
    allFaculty.find((f) => f.id === selectedTimetableFacultyId) ||
    allFaculty[0];

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Navy Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#0F2544] text-white flex-col justify-between shrink-0 sticky top-0 h-screen">
        <div className="p-5 space-y-6">
          <div className="px-2 pt-1">
            <span className="font-display font-bold text-lg tracking-tight text-white block">
              FacultyConnect
            </span>
            <span className="text-[11px] text-teal-300 font-medium">
              PESCE Mandya
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.Icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'map') setMapFocusFacultyId(null);
                    setSection(item.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {canSwitchRoles && dbUser && (
            <div className="pt-4 border-t border-white/15 space-y-2 px-1">
              <p className="text-[11px] font-medium text-slate-400">
                Role View Switcher
              </p>
              <div className="grid grid-cols-3 gap-1 bg-white/10 p-1 rounded-lg">
                {(['student', 'faculty', 'admin'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      switchRole(r);
                      setSection('dashboard');
                    }}
                    className={`py-1.5 text-[11px] font-medium rounded-md capitalize transition-colors ${
                      dbUser.role === r
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              {dbUser.role === 'faculty' && allFaculty.length > 0 && (
                <div className="space-y-1 pt-1">
                  <label className="text-[10px] text-slate-400 block">
                    Inspect PESCE Faculty Profile
                  </label>
                  <select
                    value={myFacultyProfile?.id || ''}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (nextId) switchRole('faculty', nextId);
                    }}
                    aria-label="Inspect faculty profile"
                    className="w-full px-2 py-1.5 text-[11px] bg-white/10 border border-white/15 rounded-md text-white focus:outline-none"
                  >
                    {allFaculty.map((f) => (
                      <option
                        key={f.id}
                        value={f.id}
                        className="text-slate-900 bg-white"
                      >
                        {f.fullName} ({f.department.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/15 space-y-3">
          <div className="px-2">
            <p className="text-xs font-semibold text-white truncate">
              {dbUser?.fullName}
            </p>
            <p className="text-[11px] text-slate-400 capitalize truncate">
              {dbUser?.role} · {dbUser?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 rounded-lg flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 bg-[#0F2544] text-white flex flex-col justify-between h-full z-10 p-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-lg text-white">
                  FacultyConnect
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'map') setMapFocusFacultyId(null);
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        section === item.id
                          ? 'bg-teal-600 text-white'
                          : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              {canSwitchRoles && dbUser && (
                <div className="pt-4 border-t border-white/15 space-y-2">
                  <p className="text-[11px] text-slate-400">Role View</p>
                  <div className="grid grid-cols-3 gap-1 bg-white/10 p-1 rounded-lg">
                    {(['student', 'faculty', 'admin'] as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          switchRole(r);
                          setSection('dashboard');
                          setMobileMenuOpen(false);
                        }}
                        className={`py-1.5 text-[11px] font-medium rounded-md capitalize ${
                          dbUser.role === r
                            ? 'bg-teal-600 text-white'
                            : 'text-slate-300'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  {dbUser.role === 'faculty' && allFaculty.length > 0 && (
                    <select
                      value={myFacultyProfile?.id || ''}
                      onChange={(e) => {
                        const nextId = Number(e.target.value);
                        if (nextId) switchRole('faculty', nextId);
                      }}
                      aria-label="Inspect faculty profile"
                      className="w-full px-2 py-1.5 text-[11px] bg-white/10 border border-white/15 rounded-md text-white"
                    >
                      {allFaculty.map((f) => (
                        <option
                          key={f.id}
                          value={f.id}
                          className="text-slate-900 bg-white"
                        >
                          {f.fullName} ({f.department.code})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={signOut}
              className="w-full px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 rounded-lg flex items-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb/Title — Nav — Action */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-base sm:text-lg text-[#0F2544] truncate">
                {sectionTitleMap[section]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications"
              className="relative px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-white bg-teal-600 rounded">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {dataError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-3 text-xs text-red-700">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={loadAllData}
                className="px-3 py-1 bg-white border border-red-200 rounded-md font-medium"
              >
                Retry
              </button>
            </div>
          )}

          {section === 'dashboard' && (
            <>
              {dbUser?.role === 'admin' ? (
                <AdminDashboard
                  faculty={allFaculty}
                  departments={departments}
                  classrooms={classrooms}
                  appointments={appointments}
                  onRefreshAll={loadAllData}
                />
              ) : dbUser?.role === 'faculty' ? (
                <FacultyDashboard
                  facultyProfile={myFacultyProfile}
                  appointments={appointments}
                  classrooms={classrooms}
                  onRefresh={loadAllData}
                />
              ) : (
                <StudentDashboard
                  faculty={faculty}
                  assignedMentor={assignedMentor}
                  stats={stats}
                  recentlyUpdated={recentlyUpdated}
                  appointments={appointments}
                  departments={departments}
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                  selectedDepartmentId={selectedDepartmentId}
                  onDepartmentChange={setSelectedDepartmentId}
                  selectedStatus={selectedStatus}
                  onStatusChange={setSelectedStatus}
                  loading={dataLoading}
                  onSelectFaculty={(fac, tab = 'schedule') => {
                    setModalFaculty(fac);
                    setModalTab(tab);
                  }}
                  onLocateOnMap={handleLocateOnMap}
                  onCancelAppointment={handleCancelAppointment}
                />
              )}
            </>
          )}

          {section === 'directory' && (
            <StudentDashboard
              faculty={faculty}
              assignedMentor={assignedMentor}
              stats={stats}
              recentlyUpdated={recentlyUpdated}
              appointments={appointments}
              departments={departments}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              selectedDepartmentId={selectedDepartmentId}
              onDepartmentChange={setSelectedDepartmentId}
              selectedStatus={selectedStatus}
              onStatusChange={setSelectedStatus}
              loading={dataLoading}
              onSelectFaculty={(fac, tab = 'schedule') => {
                setModalFaculty(fac);
                setModalTab(tab);
              }}
              onLocateOnMap={handleLocateOnMap}
              onCancelAppointment={handleCancelAppointment}
            />
          )}

          {section === 'map' && (
            <CampusMapView
              focusedFacultyId={mapFocusFacultyId}
              onSelectFaculty={(fac, tab = 'schedule') => {
                setModalFaculty(fac);
                setModalTab(tab);
              }}
            />
          )}

          {section === 'timetables' && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    Faculty Teaching & Consultation Timetables
                  </h2>
                  <p className="text-xs text-slate-500">
                    Select a faculty member to view daily or weekly routines.
                  </p>
                </div>

                <select
                  value={selectedTimetableFaculty?.id || ''}
                  onChange={(e) =>
                    setSelectedTimetableFacultyId(Number(e.target.value))
                  }
                  aria-label="Select faculty timetable"
                  className="px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-slate-50"
                >
                  {allFaculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.fullName} — {f.department.code}
                    </option>
                  ))}
                </select>
              </div>

              {selectedTimetableFaculty && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <StatusIndicator
                        status={selectedTimetableFaculty.availability.status}
                      />
                      <span className="text-xs text-slate-600">
                        {selectedTimetableFaculty.availability.detail}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalFaculty(selectedTimetableFaculty);
                        setModalTab('book');
                      }}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Book Appointment
                    </button>
                  </div>

                  <TimetableGrid
                    slots={selectedTimetableFaculty.timetable}
                    mode="weekly"
                  />
                </div>
              )}
            </div>
          )}

          {section === 'appointments' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="font-display font-semibold text-base text-slate-900">
                    {dbUser?.role === 'admin'
                      ? 'All Campus Appointments'
                      : dbUser?.role === 'faculty'
                        ? 'Student Consultation Requests'
                        : 'My Appointment Requests'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live status updates are pushed via WebSockets.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {appointments.length} total
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <th className="py-3 px-4">Date & Time</th>
                      <th className="py-3 px-4">Faculty</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Purpose</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-slate-500"
                        >
                          No appointments found.
                        </td>
                      </tr>
                    ) : (
                      appointments.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {a.appointmentDate} · {a.startTime}–{a.endTime}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {a.faculty?.fullName}
                            <div className="text-[11px] text-slate-500 font-normal">
                              {a.faculty?.officeCode} · {a.faculty?.buildingName}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {a.student?.fullName}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs">
                            <p className="truncate">{a.purpose}</p>
                            {a.facultyNote && (
                              <p className="text-[11px] text-teal-700 truncate">
                                Note: {a.facultyNote}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 capitalize font-medium text-slate-800">
                            {a.status}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {(a.status === 'pending' ||
                              a.status === 'rescheduled') &&
                              dbUser?.role === 'student' && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelAppointment(a.id)}
                                  className="text-red-700 hover:underline font-medium"
                                >
                                  Cancel
                                </button>
                              )}
                            {(a.status === 'pending' ||
                              a.status === 'rescheduled') &&
                              (dbUser?.role === 'faculty' ||
                                dbUser?.role === 'admin') && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(`/api/appointments/${a.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ action: 'approve' }),
                                        });
                                        pushToast(
                                          'Appointment Approved',
                                          'Consultation slot has been confirmed.'
                                        );
                                        loadAllData();
                                      } catch (err) {
                                        pushToast(
                                          'Approval Failed',
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to approve appointment'
                                        );
                                      }
                                    }}
                                    className="text-emerald-700 hover:underline font-medium"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(`/api/appointments/${a.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({ action: 'reject' }),
                                        });
                                        pushToast(
                                          'Appointment Declined',
                                          'Consultation request was declined.'
                                        );
                                        loadAllData();
                                      } catch (err) {
                                        pushToast(
                                          'Action Failed',
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to decline appointment'
                                        );
                                      }
                                    }}
                                    className="text-red-700 hover:underline font-medium"
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <FacultyDetailModal
        faculty={modalFaculty}
        initialTab={modalTab}
        onClose={() => setModalFaculty(null)}
        onLocateOnMap={handleLocateOnMap}
        onAppointmentBooked={loadAllData}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkRead={handleMarkNotificationRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
      />

      {/* Live Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto bg-[#0F2544] text-white border border-white/15 rounded-xl p-3.5 shadow-lg"
            >
              <p className="text-xs font-semibold text-teal-300">{t.title}</p>
              <p className="text-xs text-slate-200 mt-0.5">{t.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <FacultyConnectWorkspace />
    </AuthProvider>
  );
}
