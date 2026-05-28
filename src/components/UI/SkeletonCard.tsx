// src/components/UI/SkeletonCard.tsx
// Phase 2.1-B3: updated to match ModuleCard DOM structure exactly.

import React from 'react';

const SkeletonCard: React.FC = () => (
  <div className="card p-3 animate-pulse">

    {/* Row 1: status dot | name + description | flask badge */}
    <div className="flex items-start gap-2 mb-2.5">
      <span className="w-2 h-2 rounded-full mt-1.5 shrink-0 bg-bg-surface" />

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="h-3.5 w-[55%] rounded-sm bg-bg-surface" />
        <div className="h-3   w-[40%] rounded-sm bg-bg-surface" />
      </div>

      {/* flask + test_count StatPill */}
      <div className="h-3.5 w-10 rounded-sm bg-bg-surface shrink-0" />
    </div>

    {/* Row 2: Check | X | Clock | Layers + passRate% */}
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-3">
        <div className="h-3.5 w-8 rounded-sm bg-bg-surface" />
        <div className="h-3.5 w-6 rounded-sm bg-bg-surface" />
        <div className="h-3.5 w-9 rounded-sm bg-bg-surface" />
        <div className="h-3.5 w-9 rounded-sm bg-bg-surface" />
      </div>
      <div className="h-3.5 w-8 rounded-sm bg-bg-surface" />
    </div>

    {/* Row 3: segmented progress bar */}
    <div className="h-1.5 w-full rounded-full bg-bg-surface" />
  </div>
);

export default SkeletonCard;
