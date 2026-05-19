// src/components/TestExecution/components/LockedScreen.tsx
import React from "react";
import { Lock, ArrowLeft } from "lucide-react";

interface Props {
  locked_by_name: string;
  test_name:      string;
  onBack:         () => void;
}

const LockedScreen: React.FC<Props> = ({ locked_by_name, test_name, onBack }) => (
  <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 py-12 text-center">
    <div className="w-16 h-16 rounded-full bg-[color-mix(in_srgb,var(--color-warn)_10%,transparent)] border-2 border-[color-mix(in_srgb,var(--color-warn)_30%,transparent)] flex items-center justify-center">
      <Lock size={28} className="text-warn" />
    </div>
    <div>
      <h2 className="text-base font-bold text-t-primary mb-1">Test Currently Locked</h2>
      <p className="text-sm text-t-muted max-w-xs">
        <span className="font-semibold text-t-primary">{locked_by_name}</span> is currently executing{" "}
        <span className="italic">"{test_name}"</span>. You can view it in read-only mode once they finish.
      </p>
    </div>
    <button
      onClick={onBack}
      className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-(--border-color) text-sm font-semibold text-t-secondary hover:text-t-primary hover:border-(--color-brand) bg-bg-card transition-colors"
    >
      <ArrowLeft size={15} /> Go Back
    </button>
  </div>
);

export default LockedScreen;
