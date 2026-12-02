import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Compass,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  Layers,
  MapPin,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { Classroom, Department, FacultyMember } from '../types/index.ts';
import { LocationTruthLabel, StatusIndicator } from './StatusIndicator.tsx';

interface CampusMapViewProps {
  focusedFacultyId?: number | null;
  onSelectFaculty: (faculty: FacultyMember, tab?: 'schedule' | 'book') => void;
}

const BUILDINGS = [
  {
    id: 'P. Malliah Block',
    zoneId: 'zone-malliah',
    deptCode: 'CSDS · CSBS',
    wing: 'Data Science & Business Systems',
    x: 30,
    y: 35,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'Computer Science Block',
    zoneId: 'zone-cs',
    deptCode: 'CSE · ISE',
    wing: 'Computer & Information Science',
    x: 340,
    y: 35,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'Artificial Intelligence Block',
    zoneId: 'zone-ai',
    deptCode: 'AIML · RAI',
    wing: 'AI & ML and Robotics',
    x: 650,
    y: 35,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'EC Engineering Block',
    zoneId: 'zone-ec',
    deptCode: 'ECE',
    wing: 'Electronics & Communication',
    x: 30,
    y: 242,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'Electrical Engineering Block',
    zoneId: 'zone-eee',
    deptCode: 'EEE',
    wing: 'Electrical & Electronics',
    x: 340,
    y: 242,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'VLSI Block',
    zoneId: 'zone-vlsi',
    deptCode: 'VLSI',
    wing: 'VLSI Design & Technology',
    x: 650,
    y: 242,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'Mechanical Department Block',
    zoneId: 'zone-mech',
    deptCode: 'ME',
    wing: 'Mechanical Engineering',
    x: 30,
    y: 449,
    w: 280,
    h: 175,
    floors: 3,
  },
  {
    id: 'Civil Block',
    zoneId: 'zone-civil',
    deptCode: 'CV',
    wing: 'Civil Engineering',
    x: 340,
    y: 449,
    w: 280,
    h: 175,
    floors: 2,
  },
  {
    id: 'Golden Jubilee Block',
    zoneId: 'zone-golden-jubilee',
    deptCode: 'PHY · CHE · MAT',
    wing: 'Physics, Chemistry & Mathematics (1st Sem)',
    x: 650,
    y: 449,
    w: 280,
    h: 175,
    floors: 3,
  },
];

export const CampusMapView: React.FC<CampusMapViewProps> = ({
  focusedFacultyId,
  onSelectFaculty,
}) => {
  const { apiFetch } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedBuilding, setSelectedBuilding] = useState<string>('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('all');
  const [selectedFloor, setSelectedFloor] = useState<string>('all');
  const [mapQuery, setMapQuery] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<{
      departments: Department[];
      classrooms: Classroom[];
      faculty: FacultyMember[];
    }>('/api/campus/map')
      .then((res) => {
        if (cancelled) return;
        setDepartments(res.departments);
        setClassrooms(res.classrooms);
        setFaculty(res.faculty);
        if (focusedFacultyId) {
          const target = res.faculty.find((f) => f.id === focusedFacultyId);
          const targetRoom =
            target?.availability.scheduledLocation || target?.officeClassroom;
          if (targetRoom) {
            setSelectedBuilding(targetRoom.buildingName);
            setSelectedRoomId(targetRoom.id);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Failed to load campus map'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiFetch, focusedFacultyId]);

  const visibleRooms = useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    return classrooms.filter((r) => {
      if (selectedBuilding !== 'all' && r.buildingName !== selectedBuilding) {
        return false;
      }
      if (roomTypeFilter !== 'all' && r.type !== roomTypeFilter) {
        return false;
      }
      if (selectedFloor !== 'all' && String(r.floor) !== selectedFloor) {
        return false;
      }
      if (q) {
        const roomMatches =
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.buildingName.toLowerCase().includes(q);
        const facultyInRoom = faculty.some(
          (f) =>
            (f.officeClassroomId === r.id ||
              f.availability.scheduledLocation?.id === r.id) &&
            (f.fullName.toLowerCase().includes(q) ||
              f.facultyCode.toLowerCase().includes(q))
        );
        return roomMatches || facultyInRoom;
      }
      return true;
    });
  }, [
    classrooms,
    selectedBuilding,
    roomTypeFilter,
    selectedFloor,
    mapQuery,
    faculty,
  ]);

  const selectedRoom = useMemo(
    () => classrooms.find((r) => r.id === selectedRoomId) || null,
    [classrooms, selectedRoomId]
  );

  const selectedBuildingDepts = useMemo(() => {
    if (selectedBuilding === 'all') return [];
    return departments.filter((d) => d.buildingName === selectedBuilding);
  }, [departments, selectedBuilding]);

  const associatedFaculty = useMemo(() => {
    const q = mapQuery.trim().toLowerCase();
    let list = faculty;
    if (selectedRoom) {
      list = faculty.filter(
        (f) =>
          f.officeClassroomId === selectedRoom.id ||
          f.availability.scheduledLocation?.id === selectedRoom.id
      );
    } else if (selectedBuilding !== 'all') {
      list = faculty.filter(
        (f) =>
          f.department.buildingName === selectedBuilding ||
          f.officeClassroom?.buildingName === selectedBuilding
      );
    }
    if (q && !selectedRoom) {
      list = list.filter(
        (f) =>
          f.fullName.toLowerCase().includes(q) ||
          f.facultyCode.toLowerCase().includes(q) ||
          f.department.buildingName.toLowerCase().includes(q) ||
          f.department.name.toLowerCase().includes(q) ||
          (f.officeClassroom?.code || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [faculty, selectedRoom, selectedBuilding, mapQuery]);

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8">
        <div className="h-[460px] bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* PESCE 9-Block Campus Directory Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {BUILDINGS.map((b) => {
          const blockDepts = departments.filter((d) => d.buildingName === b.id);
          const bRooms = classrooms.filter((r) => r.buildingName === b.id);
          const bFaculty = faculty.filter(
            (f) => f.department.buildingName === b.id
          );
          const availCount = bFaculty.filter(
            (f) => f.availability.status === 'available'
          ).length;
          const active = selectedBuilding === b.id;

          return (
            <div
              key={b.id}
              onClick={() => {
                setSelectedBuilding(active ? 'all' : b.id);
                setSelectedRoomId(null);
                setSelectedFloor('all');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedBuilding(active ? 'all' : b.id);
                  setSelectedRoomId(null);
                  setSelectedFloor('all');
                }
              }}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-50/70 border-teal-600'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-semibold text-sm text-[#0F2544]">
                  {b.id}
                </span>
                <span className="font-mono text-[11px] font-semibold text-teal-700 shrink-0">
                  {blockDepts.map((d) => d.code).join(' · ') || b.deptCode}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {blockDepts.length > 0
                  ? blockDepts.map((d) => d.name).join(' · ')
                  : b.wing}
              </p>

              {blockDepts.some((d) => d.websiteUrl) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
                  {blockDepts
                    .filter((d) => d.websiteUrl)
                    .map((d) => (
                      <a
                        key={d.id}
                        href={d.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline"
                      >
                        <span>{d.code} Portal</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 mt-2.5 pt-2.5 border-t border-slate-100">
                <span>
                  {bRooms.length} rooms · {b.floors} floors
                </span>
                <span className="text-emerald-700 font-medium">
                  {availCount}/{bFaculty.length} available
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={mapQuery}
            onChange={(e) => {
              setMapQuery(e.target.value);
              setSelectedRoomId(null);
            }}
            placeholder="Locate PESCE block (P. Malliah, VLSI, Golden Jubilee), room (PMB-301), or professor..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'all', label: 'All Spaces' },
              { id: 'office', label: 'Faculty Offices' },
              { id: 'laboratory', label: 'Labs' },
              { id: 'classroom', label: 'Classrooms' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRoomTypeFilter(t.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roomTypeFilter === t.id
                    ? 'bg-white text-[#0F2544] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={selectedFloor}
            onChange={(e) => setSelectedFloor(e.target.value)}
            aria-label="Filter by floor"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
          >
            <option value="all">All Floors</option>
            <option value="1">Floor 1</option>
            <option value="2">Floor 2</option>
            <option value="3">Floor 3</option>
          </select>
        </div>
      </div>

      {/* Map + Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <Compass className="w-4 h-4 text-teal-600" />
              <span>PESCE Mandya Interactive Campus & Office Map</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" />
                Faculty Office
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" />
                Laboratory
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F2544] inline-block" />
                Classroom
              </span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
            <svg
              viewBox="0 0 960 660"
              className="w-full h-auto block select-none"
              role="img"
              aria-label="PESCE Mandya Campus Buildings and Faculty Offices Map"
            >
              <rect x="0" y="0" width="960" height="660" fill="#F8FAFC" />

              {/* Campus Pathways */}
              <line
                x1="325"
                y1="20"
                x2="325"
                y2="640"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeDasharray="6 4"
              />
              <line
                x1="635"
                y1="20"
                x2="635"
                y2="640"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeDasharray="6 4"
              />
              <line
                x1="20"
                y1="226"
                x2="940"
                y2="226"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeDasharray="6 4"
              />
              <line
                x1="20"
                y1="433"
                x2="940"
                y2="433"
                stroke="#E2E8F0"
                strokeWidth="12"
                strokeDasharray="6 4"
              />

              {BUILDINGS.map((b) => {
                const isSelected = selectedBuilding === b.id;
                const blockDepts = departments.filter(
                  (d) => d.buildingName === b.id
                );
                const codeLabel =
                  blockDepts.map((d) => d.code).join('·') || b.deptCode;

                return (
                  <g
                    key={b.id}
                    onClick={() => {
                      setSelectedBuilding(
                        selectedBuilding === b.id ? 'all' : b.id
                      );
                      setSelectedRoomId(null);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx="10"
                      fill={isSelected ? '#F0FDFA' : '#FFFFFF'}
                      stroke={isSelected ? '#0D9488' : '#CBD5E1'}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                    />
                    <rect
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height="32"
                      rx="10"
                      fill={isSelected ? '#0D9488' : '#0F2544'}
                    />
                    <rect
                      x={b.x}
                      y={b.y + 20}
                      width={b.w}
                      height="12"
                      fill={isSelected ? '#0D9488' : '#0F2544'}
                    />
                    <text
                      x={b.x + 12}
                      y={b.y + 20}
                      fontSize="12"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {b.id}
                    </text>
                    <text
                      x={b.x + b.w - 10}
                      y={b.y + 20}
                      textAnchor="end"
                      fontSize="10"
                      fontWeight="600"
                      fill="#99F6E4"
                    >
                      {codeLabel}
                    </text>
                  </g>
                );
              })}

              {visibleRooms.map((room) => {
                const isSelected = selectedRoomId === room.id;
                const fill =
                  room.type === 'office'
                    ? '#0D9488'
                    : room.type === 'laboratory'
                      ? '#4F46E5'
                      : '#0F2544';
                return (
                  <g
                    key={room.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedRoomId(room.id);
                      setSelectedBuilding(room.buildingName);
                    }}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={room.mapX}
                        cy={room.mapY}
                        r="28"
                        fill="none"
                        stroke="#0D9488"
                        strokeWidth="2.5"
                      />
                    )}
                    <rect
                      x={room.mapX - 40}
                      y={room.mapY - 15}
                      width="80"
                      height="30"
                      rx="6"
                      fill={isSelected ? '#0F2544' : fill}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x={room.mapX}
                      y={room.mapY + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill="#FFFFFF"
                      style={{ fontFamily: 'JetBrains Mono, monospace' }}
                    >
                      {room.code}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <p className="text-[11px] text-slate-500 mt-2.5">
            Click any PESCE building block or room pin to inspect floor
            directories, department web portals, and assigned faculty offices.
          </p>
        </div>

        {/* Right Inspector Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
          {selectedRoom ? (
            <div className="pb-4 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-teal-700">
                  {selectedRoom.code}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedRoomId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Show all rooms in {selectedRoom.buildingName}
                </button>
              </div>
              <h3 className="font-display font-semibold text-base text-slate-900">
                {selectedRoom.name}
              </h3>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {selectedRoom.buildingName}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  Floor {selectedRoom.floor}
                </span>
                <span className="capitalize">
                  {selectedRoom.type} · Cap {selectedRoom.capacity}
                </span>
              </div>
            </div>
          ) : (
            <div className="pb-4 border-b border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-semibold text-base text-slate-900">
                  {selectedBuilding === 'all'
                    ? 'PESCE Campus Buildings & Offices'
                    : `${selectedBuilding}`}
                </h3>
                {selectedBuilding !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedBuilding('all')}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    All Blocks
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {visibleRooms.length} matching spaces · Select a room pin or
                directory button below to inspect.
              </p>
              {selectedBuildingDepts.length > 0 && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {selectedBuildingDepts
                    .filter((d) => d.websiteUrl)
                    .map((d) => (
                      <a
                        key={d.id}
                        href={d.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                      >
                        <span>{d.name}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1">
            <h4 className="text-xs font-semibold text-slate-700">
              Associated Faculty ({associatedFaculty.length})
            </h4>

            {associatedFaculty.length === 0 ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                No faculty office or active session currently mapped to this
                selection.
              </div>
            ) : (
              associatedFaculty.map((fac) => (
                <div
                  key={fac.id}
                  className="p-3.5 border border-slate-200 rounded-xl space-y-2 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {fac.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {fac.designation} · {fac.department.code}
                      </p>
                    </div>
                    <StatusIndicator status={fac.availability.status} />
                  </div>

                  <LocationTruthLabel
                    scheduledLabel={fac.availability.scheduledLocationLabel}
                    isVerified={fac.availability.verifiedPresence.isVerified}
                    verifiedAt={fac.availability.verifiedPresence.verifiedAt}
                    verifiedNote={fac.availability.verifiedPresence.note}
                  />

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectFaculty(fac, 'schedule')}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0"
                    >
                      Timetable
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectFaculty(fac, 'book')}
                      className="px-2.5 py-1 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-md whitespace-nowrap shrink-0"
                    >
                      Book Slot
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {!selectedRoom && visibleRooms.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-700 mb-2">
                Rooms, Labs & Offices ({visibleRooms.length})
              </p>
              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                {visibleRooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedRoomId(r.id);
                      setSelectedBuilding(r.buildingName);
                    }}
                    className="text-left px-2.5 py-1.5 text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg truncate flex items-center justify-between gap-1.5"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      {r.type === 'laboratory' ? (
                        <FlaskConical className="w-3 h-3 text-indigo-600 shrink-0" />
                      ) : r.type === 'office' ? (
                        <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                      ) : (
                        <GraduationCap className="w-3 h-3 text-[#0F2544] shrink-0" />
                      )}
                      <span className="font-mono text-[11px] font-medium text-slate-800">
                        {r.code}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      F{r.floor}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
