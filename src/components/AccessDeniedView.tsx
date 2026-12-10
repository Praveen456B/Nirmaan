import { ShieldAlert } from 'lucide-react';
import type { AppRole } from '../types.ts';

interface AccessDeniedViewProps {
  role: AppRole;
  attemptedPath: string;
  onGoHome: () => void;
}

export function AccessDeniedView({
  role,
  attemptedPath,
  onGoHome,
}: AccessDeniedViewProps) {
  return (
    <div className="bg-white/95 border border-[#D0DCEB] rounded-xl p-8 max-w-xl mx-auto text-center shadow-xs space-y-4 my-8">
      <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-[#E02028] flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>
      <h2 className="font-display text-xl font-bold text-[#184078]">
        Access Denied (403)
      </h2>
      <p className="text-sm text-slate-600 leading-relaxed">
        Your current role (
        <span className="font-mono text-xs bg-[#E6EEF8] text-[#184078] px-1.5 py-0.5 rounded">
          {role}
        </span>
        ) does not have permission to access{' '}
        <span className="font-mono text-xs text-slate-800">{attemptedPath}</span>.
      </p>
      <button
        type="button"
        onClick={onGoHome}
        className="px-4 py-2 text-xs font-medium text-white bg-[#184078] hover:bg-[#12315C] rounded-lg cursor-pointer"
      >
        Return to Authorized Dashboard
      </button>
    </div>
  );
}
