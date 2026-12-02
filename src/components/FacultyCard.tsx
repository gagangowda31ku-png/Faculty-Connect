import React, { useEffect, useState } from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import { FacultyMember } from '../types/index.ts';
import {
  formatRelativeTime,
  LocationTruthLabel,
  StatusIndicator,
} from './StatusIndicator.tsx';

interface FacultyCardProps {
  faculty: FacultyMember;
  onSelectFaculty: (faculty: FacultyMember, initialTab?: 'schedule' | 'book') => void;
  onLocateOnMap: (faculty: FacultyMember) => void;
}

function getInitials(name: string): string {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const FacultyCard: React.FC<FacultyCardProps> = ({
  faculty,
  onSelectFaculty,
  onLocateOnMap,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [faculty.avatarUrl]);

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors">
      <div className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {faculty.avatarUrl && !imgFailed ? (
              <img
                src={faculty.avatarUrl}
                alt={faculty.fullName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-12 h-12 rounded-lg object-cover object-top border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-[#0F2544] text-white font-display font-semibold text-sm flex items-center justify-center shrink-0">
                {getInitials(faculty.fullName)}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-base text-slate-900 truncate">
                {faculty.fullName}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {faculty.designation} <span aria-hidden="true">·</span>{' '}
                <span className="font-mono tabular-nums">{faculty.facultyCode}</span>
              </p>
            </div>
          </div>
          <StatusIndicator status={faculty.availability.status} />
        </div>

        <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span className="font-medium text-slate-800">
            {faculty.department.name}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono text-slate-500">
            {faculty.department.buildingName}
          </span>
        </div>

        {faculty.subjects.length > 0 && (
          <p className="text-xs text-slate-500 line-clamp-1">
            Teaches: {faculty.subjects.join(' · ')}
          </p>
        )}

        {faculty.assignedStudents && faculty.assignedStudents.length > 0 && (
          <p className="text-xs text-teal-800 font-medium line-clamp-1">
            Proctor / Mentor for:{' '}
            {faculty.assignedStudents
              .map((s) =>
                s.studentCode ? `${s.fullName} (${s.studentCode})` : s.fullName
              )
              .join(', ')}
          </p>
        )}

        <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
          <p className="text-xs text-slate-700 line-clamp-1">
            {faculty.availability.detail}
          </p>

          <LocationTruthLabel
            scheduledLabel={faculty.availability.scheduledLocationLabel}
            isVerified={faculty.availability.verifiedPresence.isVerified}
            verifiedAt={faculty.availability.verifiedPresence.verifiedAt}
            verifiedNote={faculty.availability.verifiedPresence.note}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3 h-3 text-slate-400" />
              Updated {formatRelativeTime(faculty.availability.lastUpdated)}
            </span>
            {faculty.availability.nextAvailableSlot && (
              <span className="text-teal-700 font-medium font-mono tabular-nums">
                Next open: {faculty.availability.nextAvailableSlot.label}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectFaculty(faculty, 'schedule')}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            Timetable
          </button>
          <button
            type="button"
            onClick={() => onLocateOnMap(faculty)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5" />
            Locate
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelectFaculty(faculty, 'book')}
          className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Book Slot
        </button>
      </div>
    </article>
  );
};
