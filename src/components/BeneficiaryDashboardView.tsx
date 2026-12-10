import { useEffect, useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, MapPin, ShieldAlert, User } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { BeneficiarySelfServiceResponse } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface BeneficiaryDashboardViewProps {
  userEmail: string;
  userUid: string;
  previewBeneficiaryId?: number | null;
}

export function BeneficiaryDashboardView({
  userEmail,
  userUid,
  previewBeneficiaryId,
}: BeneficiaryDashboardViewProps) {
  const [data, setData] = useState<BeneficiarySelfServiceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const query = previewBeneficiaryId
          ? `?beneficiaryId=${previewBeneficiaryId}`
          : '';
        const res = await apiFetch<BeneficiarySelfServiceResponse>(
          `/api/beneficiary/me${query}`
        );
        if (active) setData(res);
      } catch (err: unknown) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load your profile.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [previewBeneficiaryId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 bg-white/80 border border-[#D0DCEB] rounded-xl animate-pulse" />
        <div className="h-64 bg-white/80 border border-[#D0DCEB] rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
        {error}
      </div>
    );
  }

  if (!data?.linked || !data.profile) {
    return (
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl p-8 max-w-2xl mx-auto text-center shadow-xs space-y-4">
        <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-[#B37A00] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#184078]">
          Beneficiary Profile Not Linked Yet
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your Google account (<span className="font-medium text-slate-800">{userEmail}</span>) is signed in with the{' '}
          <span className="font-mono text-xs bg-[#E6EEF8] text-[#184078] px-1.5 py-0.5 rounded">
            BENEFICIARY
          </span>{' '}
          role, but it has not yet been linked to a Nirmaan beneficiary record by an administrator.
        </p>
        <div className="bg-[#F4F8FC] border border-[#D0DCEB] rounded-lg p-3 text-xs text-slate-600">
          Share your signed-in email or reference ID with your Nirmaan coordinator or administrator to link your profile:
          <p className="font-mono text-[#184078] mt-1 break-all">{userUid}</p>
        </div>
      </div>
    );
  }

  const { profile, enrollments, events } = data;
  const completedCount = enrollments.filter(
    (e) =>
      e.enrollmentStatus === 'Completed' ||
      e.enrollmentStatus === 'Placed' ||
      e.enrollmentStatus === 'Exited - Ready for Next'
  ).length;

  return (
    <div className="space-y-6">
      {/* Welcome Banner & Nirmaan ID */}
      <section className="bg-gradient-to-br from-[#184078] via-[#143566] to-[#0E2444] text-white rounded-xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#7DD3FC]">
              Welcome back to Nirmaan One
            </p>
            <h2 className="font-display text-2xl font-bold mt-1">
              {profile.fullName}
            </h2>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-sky-100/90">
              <span className="font-mono bg-[#102B52] border border-[#2B5999] px-2.5 py-1 rounded-md tabular-nums">
                {profile.nirmaanId}
              </span>
              <span>Current Stage: {profile.currentStage}</span>
            </div>
          </div>

          <div className="bg-white/10 border border-white/15 rounded-lg px-4 py-3 text-xs space-y-1 shrink-0">
            <p className="text-[#7DD3FC]">Lifecycle Status</p>
            <p className="font-semibold text-sm text-white">{profile.status}</p>
            <p className="text-sky-100/85 tabular-nums">
              {completedCount} of {enrollments.length} program{' '}
              {enrollments.length === 1 ? 'stage' : 'stages'} completed
            </p>
          </div>
        </div>
      </section>

      {/* Personal Profile Summary */}
      <section className="bg-white/95 border border-[#D0DCEB] rounded-xl p-5 shadow-xs">
        <h3 className="font-display text-sm font-semibold text-[#184078] mb-3">
          My Registered Profile
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-lg bg-[#F4F8FC] border border-[#DCE6F2]">
            <p className="text-[#4C6484] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#10B0E0]" aria-hidden="true" />
              <span>Age &amp; Gender</span>
            </p>
            <p className="font-semibold text-slate-900 mt-1">
              {profile.age} yrs · {profile.gender}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#F4F8FC] border border-[#DCE6F2]">
            <p className="text-[#4C6484] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#F8B810]" aria-hidden="true" />
              <span>District &amp; State</span>
            </p>
            <p className="font-semibold text-slate-900 mt-1">
              {profile.district}, {profile.state}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#F4F8FC] border border-[#DCE6F2]">
            <p className="text-[#4C6484] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#E02028]" aria-hidden="true" />
              <span>Education Level</span>
            </p>
            <p className="font-semibold text-slate-900 mt-1">
              {profile.educationLevel}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#F4F8FC] border border-[#DCE6F2]">
            <p className="text-[#4C6484] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#48A048]" aria-hidden="true" />
              <span>Guardian &amp; Contact</span>
            </p>
            <p className="font-semibold text-slate-900 mt-1">
              {profile.guardianName || 'N/A'}
              {profile.phone ? ` · ${profile.phone}` : ''}
            </p>
          </div>
        </div>
      </section>

      {/* My Courses & Programs */}
      <section className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC] flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#184078]">
              My Courses &amp; Programs
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Programs and training cohorts in which you are enrolled
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {enrollments.length} enrolled
          </span>
        </div>

        {enrollments.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No program enrollments recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2EAF4]">
            {enrollments.map((enr) => (
              <div key={enr.id} className="p-5 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-slate-900">
                        {enr.programName}
                      </span>
                      {enr.category && (
                        <span className="text-xs text-[#184078] bg-[#E6F7FD] border border-[#B3E4F5] px-2 py-0.5 rounded-full">
                          {enr.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Cohort: {enr.cohort} · Center: {enr.centerName}
                    </p>
                  </div>
                  <StatusText status={enr.enrollmentStatus} />
                </div>

                {enr.programDescription && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {enr.programDescription}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-1">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    Enrolled: {enr.enrolledDate}
                    {enr.exitDate ? ` · Completed/Exited: ${enr.exitDate}` : ' · Ongoing'}
                  </span>
                  {enr.attendancePct !== null && (
                    <span className="tabular-nums">
                      Attendance: <strong>{enr.attendancePct}%</strong>
                    </span>
                  )}
                  {enr.assessmentScore !== null && (
                    <span className="tabular-nums">
                      Assessment Score: <strong>{enr.assessmentScore}%</strong>
                    </span>
                  )}
                </div>

                {enr.outcomeSummary && (
                  <p className="text-xs text-slate-700 bg-[#F4F8FC] border border-[#DCE6F2] rounded-lg px-3 py-2 mt-2">
                    {enr.outcomeSummary}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Program History */}
      <section className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
          <h3 className="font-display text-sm font-semibold text-[#184078]">
            My Learning &amp; Program History
          </h3>
        </div>
        {events.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No program history milestones recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2EAF4]">
            {events.map((ev) => (
              <div key={ev.id} className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {ev.title}
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                    {ev.eventDate}
                  </span>
                </div>
                {ev.notes && (
                  <p className="text-xs text-slate-600 mt-1">{ev.notes}</p>
                )}
                <p className="text-[11px] text-slate-400 mt-1">
                  {ev.eventType}
                  {ev.programName ? ` · ${ev.programName}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
