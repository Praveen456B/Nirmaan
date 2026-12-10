import { KeyboardEvent, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Check,
  ClipboardList,
  GraduationCap,
  Laptop,
  Loader2,
  Shield,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext.tsx';
import type { AppRole } from '../types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

const HERO_TAGLINE =
  '“Every beneficiary has a journey.\nWe make every journey count.”';

const PORTAL_OPTIONS: Array<{
  role: AppRole;
  label: string;
  description: string;
  summary: string;
  icon: typeof Shield;
}> = [
  {
    role: 'ADMIN',
    label: 'Admin',
    description: 'Complete platform administration and approvals.',
    summary:
      'Full access to approvals, beneficiary profiles, enrollments, transitions, reports, and role management.',
    icon: Shield,
  },
  {
    role: 'REGISTRY',
    label: 'Registry',
    description: 'Manage and explore the shared beneficiary registry.',
    summary:
      'Search the shared beneficiary directory, inspect dossiers, track transitions, and submit new registrations.',
    icon: ClipboardList,
  },
  {
    role: 'BENEFICIARY',
    label: 'Beneficiary',
    description: 'Access your profile, programs, and enrolled courses.',
    summary:
      'Personal Nirmaan ID portal to view your enrolled courses, attendance, progress, and learning history.',
    icon: GraduationCap,
  },
];

const JOURNEY_STAGES = [
  { label: 'School Adoption', icon: BookOpen },
  { label: 'Digital Bridge', icon: Laptop },
  { label: 'Skill Development', icon: Wrench },
  { label: 'Impact Hiring', icon: Briefcase },
];

const IMPACT_PILLARS = [
  {
    title: 'Education',
    subtitle: 'Building strong foundations.',
    icon: BookOpen,
    accent: 'text-[#7DD3FC] bg-[#16B8D4]/20 border-[#16B8D4]/35',
    delay: 0.25,
    floatDuration: 6.5,
  },
  {
    title: 'Skill Development',
    subtitle: 'Turning potential into capability.',
    icon: Wrench,
    accent: 'text-[#FDE68A] bg-[#F8B810]/20 border-[#F8B810]/35',
    delay: 0.4,
    floatDuration: 7.4,
  },
  {
    title: 'Impact Hiring',
    subtitle: 'Connecting talent with opportunities.',
    icon: Briefcase,
    accent: 'text-[#BBF7D0] bg-[#48A048]/25 border-[#48A048]/40',
    delay: 0.55,
    floatDuration: 6.9,
  },
];

function GoogleLogoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-4 h-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
    </svg>
  );
}

export function SignInView() {
  const { signInWithGoogle, authError } = useAuth();
  const [imgError, setImgError] = useState(false);
  const [selectedPortal, setSelectedPortal] = useState<AppRole>('ADMIN');
  const [signingIn, setSigningIn] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [typedCount, setTypedCount] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveStageIdx((prev) => (prev + 1) % JOURNEY_STAGES.length);
    }, 2200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setTypedCount(HERO_TAGLINE.length);
      return;
    }

    setTypedCount(0);

    let stepTimer: ReturnType<typeof setTimeout> | undefined;
    let current = 0;

    const typeNext = () => {
      current += 1;
      setTypedCount(current);
      if (current < HERO_TAGLINE.length) {
        stepTimer = setTimeout(typeNext, 36);
      }
    };

    const startTimer = setTimeout(typeNext, 160);

    return () => {
      clearTimeout(startTimer);
      if (stepTimer) clearTimeout(stepTimer);
    };
  }, []);

  const activePortal =
    PORTAL_OPTIONS.find((opt) => opt.role === selectedPortal) ||
    PORTAL_OPTIONS[0];

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await signInWithGoogle(selectedPortal);
    } finally {
      setSigningIn(false);
    }
  };

  const handleRoleKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = PORTAL_OPTIONS[(idx + 1) % PORTAL_OPTIONS.length];
      setSelectedPortal(next.role);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        PORTAL_OPTIONS[
          (idx - 1 + PORTAL_OPTIONS.length) % PORTAL_OPTIONS.length
        ];
      setSelectedPortal(prev.role);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <main className="min-h-screen lg:h-dvh lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-12 items-stretch overflow-x-hidden bg-[#FAFBFD]">
        {/* Left Section: Polished Editorial Login Panel */}
        <div className="lg:col-span-6 relative flex flex-col justify-between p-5 sm:p-8 lg:px-10 lg:py-6 xl:px-12 xl:py-8 lg:h-full lg:overflow-y-auto no-scrollbar bg-gradient-to-br from-[#EAF4FC]/70 via-[#FFFFFF] to-[#FAFBFD] border-b lg:border-b-0 lg:border-r border-[#D5E3F2]">
          {/* Soft ambient accent */}
          <div
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#16B8D4]/10 blur-3xl"
            aria-hidden="true"
          />

          {/* Top Brand Identity */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="relative flex items-center justify-between gap-4 shrink-0"
          >
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/image.png"
                alt="Nirmaan.org"
                className="h-14 sm:h-16 w-auto shrink-0 object-contain"
              />
              <div className="hidden sm:block h-9 w-px bg-[#D5E3F2]" aria-hidden="true" />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#19477F] whitespace-nowrap">
                    Nirmaan <span className="text-[#16B8D4]">One</span>
                  </span>
                </div>
                <p className="text-[11px] font-medium text-[#4A688E]">
                  Lifecycle Beneficiary Tracking System
                </p>
              </div>
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#193B65] bg-[#EAF4FC] border border-[#CBE2F6] rounded-full whitespace-nowrap">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#16B8D4] animate-pulse"
                aria-hidden="true"
              />
              nirmaan.org
            </span>
          </motion.div>

          {/* Hero Copy & Interactive Auth Form */}
          <div className="relative max-w-xl my-6 lg:my-2 space-y-3.5 xl:space-y-4">
            <div className="w-full">
              <h1
                aria-label="Every beneficiary has a journey. We make every journey count."
                className="relative w-full min-h-[4.6rem] sm:min-h-[4.8rem] xl:min-h-[5.4rem] whitespace-pre-line font-display italic text-[21px] sm:text-[28px] xl:text-[32px] font-semibold text-[#193B65] tracking-tight leading-[1.22]"
              >
                {/* Invisible ghost text permanently reserves exact responsive height and width */}
                <span
                  aria-hidden="true"
                  className="invisible select-none pointer-events-none block"
                >
                  {HERO_TAGLINE}
                </span>

                {/* Sequentially typed italic text layered cleanly inside reserved bounds */}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 block"
                >
                  {HERO_TAGLINE.slice(0, typedCount)}
                  <span
                    className="inline-block w-[2.5px] h-[0.86em] align-[-0.08em] ml-0.5 rounded-full bg-[#16B8D4] animate-cursor-blink"
                  />
                </span>
              </h1>
            </div>

            {/* Interactive 3-Card Role Selector */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.28 }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4A688E]">
                  Select Sign-In Role
                </span>
                
              </div>

              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                role="radiogroup"
                aria-label="Select user role portal"
              >
                {PORTAL_OPTIONS.map((opt, idx) => {
                  const Icon = opt.icon;
                  const active = selectedPortal === opt.role;
                  return (
                    <button
                      key={opt.role}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedPortal(opt.role)}
                      onKeyDown={(e) => handleRoleKeyDown(e, idx)}
                      className={`group relative text-left rounded-xl p-2.5 xl:p-3 transition-all duration-200 cursor-pointer border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#19477F] ${
                        active
                          ? 'border-[#19477F] bg-white shadow-[0_8px_20px_-6px_rgba(25,71,127,0.28)] -translate-y-0.5'
                          : 'border-[#D5E3F2] bg-white/75 hover:bg-white hover:border-[#9CC3E8] hover:-translate-y-0.5'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="activeRoleHighlight"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#EAF4FC]/70 via-white to-[#EAF4FC]/30 ring-1 ring-[#16B8D4]/40 pointer-events-none"
                          aria-hidden="true"
                        />
                      )}

                      <div className="relative flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors duration-200 ${
                              active
                                ? 'bg-[#19477F] text-white'
                                : 'bg-[#EAF4FC] text-[#19477F] group-hover:bg-[#DCECF9]'
                            }`}
                          >
                            <Icon
                              className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-105"
                              aria-hidden="true"
                            />
                          </span>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center transition-all ${
                              active
                                ? 'bg-[#16B8D4] text-white scale-100'
                                : 'border border-[#C2D6EC] bg-transparent scale-90 opacity-60'
                            }`}
                            aria-hidden="true"
                          >
                            {active && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                        </div>

                        <div>
                          <p
                            className={`font-display text-xs xl:text-sm font-bold ${
                              active ? 'text-[#19477F]' : 'text-[#193B65]'
                            }`}
                          >
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
                            {opt.description}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
                <br /><br />
              {/* <motion.p
                key={activePortal.role}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                aria-live="polite"
                className="text-[11px] xl:text-xs text-[#193B65] bg-[#EAF4FC]/70 border border-[#CBE2F6] rounded-lg px-3 py-2 leading-relaxed"
              >
                <span className="font-semibold text-[#19477F]">
                  {activePortal.label} Portal:
                </span>{' '}
                {activePortal.summary}
              </motion.p> */}
            </motion.div>

            {/* Google Sign-In CTA & PWA Install */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.34 }}
              className="space-y-2"
            >
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                <motion.button
                  type="button"
                  disabled={signingIn}
                  whileHover={signingIn ? undefined : { y: -1 }}
                  whileTap={signingIn ? undefined : { scale: 0.99 }}
                  onClick={handleSignIn}
                  className="w-full sm:w-auto group relative inline-flex items-center justify-center gap-2.5 px-4 py-2.5 min-h-[44px] bg-[#19477F] hover:bg-[#133866] disabled:opacity-65 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold rounded-xl shadow-[0_8px_20px_-6px_rgba(25,71,127,0.45)] hover:shadow-[0_12px_24px_-6px_rgba(25,71,127,0.55)] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#19477F]"
                >
                  <span className="w-6 h-6 rounded-md bg-white flex items-center justify-center shrink-0">
                    {signingIn ? (
                      <Loader2
                        className="w-3.5 h-3.5 text-[#19477F] animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <GoogleLogoIcon />
                    )}
                  </span>
                  <span>
                    {signingIn
                      ? `Signing in (${activePortal.label})...`
                      : `Sign in with Google (${activePortal.label})`}
                  </span>
                  {!signingIn && (
                    <ArrowRight
                      className="w-4 h-4 shrink-0 text-[#7DD3FC] transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  )}
                </motion.button>

                <PWAInstallButton variant="signin" />
              </div>

              {authError && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="alert"
                  className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-xl px-3.5 py-2"
                >
                  {authError}
                </motion.div>
              )}

              <div className="flex items-center gap-2 text-[11px] text-[#4A688E]">
                <ShieldCheck
                  className="w-3.5 h-3.5 text-[#16B8D4] shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Opens Google account picker. Access is strictly enforced by your assigned role.
                </span>
              </div>
            </motion.div>
          </div>

          {/* Dynamic 4-Stage Lifecycle Journey Visualization */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.42 }}
            className="relative pt-3.5 border-t border-[#D5E3F2] shrink-0"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A688E]">
                Beneficiary Lifecycle Continuity
              </span>
              <span className="text-[10px] font-medium text-[#19477F]">
                4 Connected Stages
              </span>
            </div>

            <div className="relative">
              {/* Connecting Track + Moving Cyan Glow (Desktop/Tablet) */}
              <div
                className="hidden sm:block absolute top-3.5 left-6 right-6 h-0.5 bg-[#D5E3F2] overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-[#16B8D4] to-transparent animate-journey-glow" />
              </div>

              <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2">
                {JOURNEY_STAGES.map((stage, idx) => {
                  const Icon = stage.icon;
                  const isHighlighted = idx === activeStageIdx;
                  return (
                    <div
                      key={stage.label}
                      className="flex sm:flex-col items-center sm:text-center gap-2 sm:gap-1"
                    >
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all duration-300 shrink-0 ${
                          isHighlighted
                            ? 'bg-[#19477F] border-[#16B8D4] text-white shadow-[0_0_0_4px_rgba(22,184,212,0.18)] scale-105'
                            : 'bg-white border-[#CBE2F6] text-[#19477F]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <span
                        className={`text-[11px] font-medium leading-tight transition-colors ${
                          isHighlighted
                            ? 'text-[#19477F] font-semibold'
                            : 'text-[#4A688E]'
                        }`}
                      >
                        {stage.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Right Section: Cinematic Classroom Experience */}
        <div className="lg:col-span-6 relative min-h-[360px] sm:min-h-[420px] lg:min-h-0 lg:h-full bg-[#19477F] overflow-hidden flex flex-col justify-between">
          {!imgError ? (
            <img
              src="/src/assets/images/nirmaan_school_adoption_1796641800772.jpg"
              alt="Students learning together in a Nirmaan School Adoption classroom"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="absolute inset-0 w-full h-full object-cover animate-ken-burns"
            />
          ) : (
            <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#19477F] via-[#133866] to-[#0E2444] p-12 text-center">
              <BookOpen
                className="w-12 h-12 text-[#16B8D4] mb-4"
                aria-hidden="true"
              />
            </div>
          )}

          {/* Layered Cinematic Gradient Overlay */}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0A2142]/95 via-[#19477F]/55 to-[#19477F]/25"
            aria-hidden="true"
          />

          {/* Top Floating Translucent Impact Indicators */}
          <div className="relative z-10 p-6 sm:p-8 lg:p-8 xl:p-10 flex flex-col gap-2.5 max-w-sm lg:ml-auto">
            {IMPACT_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <motion.div
                  key={pillar.title}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    y: [0, -4, 0],
                  }}
                  transition={{
                    opacity: { duration: 0.5, delay: pillar.delay },
                    x: { duration: 0.5, delay: pillar.delay },
                    y: {
                      duration: pillar.floatDuration,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: pillar.delay,
                    },
                  }}
                  className="backdrop-blur-md bg-[#0E2B54]/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-white shadow-lg flex items-center gap-3"
                >
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${pillar.accent}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-display text-xs sm:text-sm font-semibold text-white">
                      {pillar.title}
                    </p>
                    <p className="text-[11px] text-sky-100/85">
                      {pillar.subtitle}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Bottom Editorial Statement */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="relative z-10 p-6 sm:p-8 lg:p-8 xl:p-11 text-white"
          >
            <div className="w-12 h-1 rounded-full bg-gradient-to-r from-[#16B8D4] to-[#F8B810] mb-3" />
            <h2
              className="font-display text-xl sm:text-2xl xl:text-[28px] font-bold leading-snug max-w-lg mb-2"
              style={{ textWrap: 'balance' }}
            >
              Every learner deserves a continuous journey of opportunity.
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/90 max-w-lg leading-relaxed">
              From foundational education to professional skills and sustainable
              livelihoods, Nirmaan connects every milestone.
            </p>
          </motion.div>
        </div>
      </main>
    </MotionConfig>
  );
}
