import React, { useState } from 'react';
import { GraduationCap, Shield, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export const OnboardingModal: React.FC = () => {
  const {
    dbUser,
    departments,
    availableFacultyToClaim,
    allFacultySummary,
    canSwitchRoles,
    apiFetch,
    refreshProfile,
  } = useAuth();

  const [fullName, setFullName] = useState(dbUser?.fullName || '');
  const [role, setRole] = useState<'student' | 'faculty' | 'admin'>(
    dbUser?.role === 'admin' ? 'admin' : 'student'
  );
  const [departmentId, setDepartmentId] = useState(
    departments[0] ? String(departments[0].id) : ''
  );
  const [studentCode, setStudentCode] = useState('4PS23CS001');
  const [mentorFacultyId, setMentorFacultyId] = useState('');
  const [claimFacultyId, setClaimFacultyId] = useState('');
  const [facultyCode, setFacultyCode] = useState('');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [subjects, setSubjects] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/auth/onboard', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          role,
          departmentId: departmentId ? Number(departmentId) : null,
          studentCode,
          mentorFacultyId: mentorFacultyId ? Number(mentorFacultyId) : null,
          claimFacultyId: claimFacultyId ? Number(claimFacultyId) : null,
          facultyCode,
          designation,
          subjects,
        }),
      });
      await refreshProfile();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to finish account setup'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 md:p-8 space-y-5 shadow-sm"
      >
        <div className="space-y-1">
          <p className="text-xs font-medium text-teal-700">
            P.E.S. College of Engineering, Mandya
          </p>
          <h1 className="font-display font-bold text-xl text-[#0F2544]">
            Complete Your FacultyConnect Profile
          </h1>
          <p className="text-sm text-slate-600">
            Select your campus role to link your department, USN/faculty record,
            and proctor assignment.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => setRole('student')}
            className={`p-3 rounded-xl border text-left transition-colors ${
              role === 'student'
                ? 'border-teal-600 bg-teal-50/70 text-[#0F2544]'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <GraduationCap className="w-5 h-5 text-teal-600 mb-1.5" />
            <div className="text-xs font-semibold">Student</div>
            <div className="text-[11px] text-slate-500">Search & book</div>
          </button>

          <button
            type="button"
            onClick={() => setRole('faculty')}
            className={`p-3 rounded-xl border text-left transition-colors ${
              role === 'faculty'
                ? 'border-teal-600 bg-teal-50/70 text-[#0F2544]'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <UserCheck className="w-5 h-5 text-teal-600 mb-1.5" />
            <div className="text-xs font-semibold">Faculty</div>
            <div className="text-[11px] text-slate-500">Manage status</div>
          </button>

          {canSwitchRoles && (
            <button
              type="button"
              onClick={() => setRole('admin')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                role === 'admin'
                  ? 'border-teal-600 bg-teal-50/70 text-[#0F2544]'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <Shield className="w-5 h-5 text-teal-600 mb-1.5" />
              <div className="text-xs font-semibold">Admin</div>
              <div className="text-[11px] text-slate-500">Campus control</div>
            </button>
          )}
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              PESCE Department
            </label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          {role === 'student' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  University Seat Number (USN)
                </label>
                <input
                  type="text"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="4PS23CS001"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Faculty Proctor
                </label>
                <select
                  value={mentorFacultyId}
                  onChange={(e) => setMentorFacultyId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="">Select Proctor (optional)</option>
                  {allFacultySummary.map((f) => (
                    <option key={f.id} value={String(f.id)}>
                      {f.fullName} ({f.facultyCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {role === 'faculty' && (
            <div className="space-y-3 pt-1">
              {availableFacultyToClaim.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Claim Your PESCE Faculty Directory Profile
                  </label>
                  <select
                    value={claimFacultyId}
                    onChange={(e) => setClaimFacultyId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">Create a new faculty profile</option>
                    {availableFacultyToClaim.map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.fullName} ({f.facultyCode} · {f.designation})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!claimFacultyId && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Faculty ID
                    </label>
                    <input
                      type="text"
                      value={facultyCode}
                      onChange={(e) => setFacultyCode(e.target.value)}
                      placeholder="PESCE-CSE-012"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Subjects (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={subjects}
                      onChange={(e) => setSubjects(e.target.value)}
                      placeholder="Algorithms, Machine Learning"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
        >
          {submitting ? 'Setting up Workspace...' : 'Continue to FacultyConnect'}
        </button>
      </form>
    </div>
  );
};
