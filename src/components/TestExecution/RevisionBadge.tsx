// src/components/TestExecution/components/RevisionBadge.tsx
import React from "react";
import { BookOpen, Lock } from "lucide-react";

interface Revision {
  name:        string;
  version?:    string | null;
  is_archived?: boolean;
}

interface Props {
  revision:   Revision;
  isReadOnly: boolean;
}

const RevisionBadge: React.FC<Props> = ({ revision, isReadOnly }) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${
      isReadOnly
        ? "border-[color-mix(in_srgb,var(--color-warn)_30%,transparent)] text-warn bg-[color-mix(in_srgb,var(--color-warn)_10%,transparent)]"
        : "border-(--border-color) text-t-muted bg-bg-card"
    }`}
  >
    {isReadOnly ? <Lock size={9} /> : <BookOpen size={9} />}
    {revision.name}{revision.version ? ` v${revision.version}` : ""}
    {isReadOnly && <span className="ml-0.5">· Read-only</span>}
  </span>
);

export default RevisionBadge;
