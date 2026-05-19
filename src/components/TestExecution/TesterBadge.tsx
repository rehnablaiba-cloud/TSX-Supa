// src/components/TestExecution/components/TesterBadge.tsx
import React from "react";
import { User } from "lucide-react";

interface Props {
  name:   string | null | undefined;
  status: "pass" | "fail" | "pending";
}

const TesterBadge: React.FC<Props> = ({ name, status }) => {
  if (!name || status === "pending") return null;
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-bg-card border border-(--border-color) text-[10px] text-t-muted max-w-[80px] truncate">
      <User size={8} className="shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
};

export default TesterBadge;
