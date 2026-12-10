import { useState } from 'react';
import { ArrowRight, BookOpen, Laptop } from 'lucide-react';
import type { Program } from '../types.ts';

export function ProgramsView({ programs }: { programs: Program[] }) {
  const [schoolImgErr, setSchoolImgErr] = useState(false);
  const [skillImgErr, setSkillImgErr] = useState(false);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden flex flex-col shadow-xs">
          <div className="h-52 bg-slate-100 relative overflow-hidden">
            {!schoolImgErr ? (
              <img
                src="/src/assets/images/nirmaan_school_adoption_1796641800772.jpg"
                alt="Nirmaan School Adoption classroom"
                referrerPolicy="no-referrer"
                onError={() => setSchoolImgErr(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#184078] text-white">
                <BookOpen className="w-10 h-10 text-[#10B0E0]" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="p-6 flex-1 bg-gradient-to-b from-white to-[#F4F8FC]">
            <p className="text-xs font-medium text-[#0B8AB3]">
              Early &amp; Secondary Foundation
            </p>
            <h2 className="font-display text-lg font-semibold text-[#184078] mt-1">
              School Adoption &amp; Digital Bridge
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Supports government school learners with STEM labs, foundational literacy, and career counseling, then bridges Grade 10–12 exits into technical readiness.
            </p>
          </div>
        </div>

        <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden flex flex-col shadow-xs">
          <div className="h-52 bg-slate-100 relative overflow-hidden">
            {!skillImgErr ? (
              <img
                src="/src/assets/images/nirmaan_skill_lab_1796641800174.jpg"
                alt="Nirmaan Skill Development training center"
                referrerPolicy="no-referrer"
                onError={() => setSkillImgErr(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#184078] text-white">
                <Laptop className="w-10 h-10 text-[#F8B810]" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="p-6 flex-1 bg-gradient-to-b from-white to-[#F4F8FC]">
            <p className="text-xs font-medium text-[#0B8AB3]">
              Vocational Skilling &amp; Careers
            </p>
            <h2 className="font-display text-lg font-semibold text-[#184078] mt-1">
              Skill Development &amp; Impact Hiring
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Equips youth aged 17–28 with industry-certified technical and ITES skills, connecting graduates directly with formal employers and retention mentorship.
            </p>
          </div>
        </div>
      </div>

      {/* Program Pathway Directory */}
      <div className="bg-white/95 border border-[#D0DCEB] rounded-xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-[#D0DCEB] bg-[#F4F8FC]">
          <h2 className="font-display text-base font-semibold text-[#184078]">
            Intervention Stages &amp; Transition Rules
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configured progression pathways used by the Nirmaan One eligibility engine
          </p>
        </div>

        <div className="divide-y divide-slate-200">
          {programs.map((prog) => {
            const nextProg = programs.find(
              (p) => p.code === prog.nextProgramCode
            );
            return (
              <div
                key={prog.id}
                className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">
                      0{prog.stageOrder}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{prog.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Ages {prog.minAge}–{prog.maxAge}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {prog.name}
                  </h3>
                  <p className="text-sm text-slate-600">{prog.description}</p>
                  <p className="text-xs text-slate-500 pt-1">
                    Eligibility Rule: {prog.eligibilityCriteria}
                  </p>
                </div>

                <div className="shrink-0 text-xs font-medium text-slate-700">
                  {nextProg ? (
                    <span className="inline-flex items-center gap-1.5 text-[#184078]">
                      <span>Next Stage: {nextProg.name}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#10B0E0]" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="text-slate-500">
                      Terminal Placement Stage
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
