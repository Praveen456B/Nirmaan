import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MinusCircle,
} from 'lucide-react';

export function StatusText({ status }: { status: string }) {
  switch (status) {
    case 'Placed':
    case 'Enrolled':
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3B873B] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Transition Ready':
    case 'Exited - Ready for Next':
    case 'Pending Review':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B37A00] whitespace-nowrap">
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Needs Follow-up':
    case 'Dropped':
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C81E25] whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Referred':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B8AB3] whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    case 'Dismissed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
          <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0 text-[#10B0E0]" aria-hidden="true" />
          <span>{status}</span>
        </span>
      );
  }
}
