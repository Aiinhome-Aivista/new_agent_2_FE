import React, { useState, useMemo } from "react";
import {
  Calendar,
  Clock,
  Repeat,
  ShieldCheck,
  Users,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  CalendarDays,
} from "lucide-react";
import { formatDate } from "../../utils";

export interface ContractCommitment {
  commitment_id?: string;
  candidate_id?: string;
  title?: string;
  name?: string;
  commitment_name?: string;
  description?: string;
  commitment_type?: string;
  frequency?: string;
  cadence?: string;
  responsible_party?: string;
  owner?: string;
  proposed_next_occurrence?: string;
  deadline?: string;
  sla_duration?: number;
  sla_unit?: string;
  working_day_rule?: boolean;
  trigger_event?: string;
  consequence?: string;
  risk_status?: string;
  current_status?: string;
  source_locator?: string;
  source_quotation?: string;
  rule?: string;
}

interface BaselineCommitmentsProps {
  commitments?: ContractCommitment[];
  scopeItems?: any[];
}

export const BaselineCommitments: React.FC<BaselineCommitmentsProps> = ({
  commitments = [],
  scopeItems = [],
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeFilter, setActiveFilter] = useState<"ALL" | "RECURRING" | "SLA" | "CLIENT" | "VENDOR">("ALL");

  // Merge direct commitments with any scope_items flagged as recurring or governance commitments
  const allCommitments = useMemo(() => {
    const list: ContractCommitment[] = [...commitments];
    const seenIds = new Set(list.map((c) => c.commitment_id || c.candidate_id || c.title || c.name));

    // Also look into scopeItems for items with is_recurring or cadence if not already present
    scopeItems.forEach((it) => {
      if ((it.is_recurring || it.recurrence_cadence || it.recurrence_frequency) && !it.parent_scope_item_id) {
        const idKey = it.name || String(it.id);
        if (!seenIds.has(idKey)) {
          seenIds.add(idKey);
          list.push({
            commitment_id: `scope_${it.id}`,
            candidate_id: it.candidate_id,
            title: it.name,
            name: it.name,
            description: it.description || it.evidence_text,
            commitment_type: "RECURRING",
            frequency: it.recurrence_frequency || (it.recurrence_cadence ? it.recurrence_cadence.toUpperCase() : "RECURRING"),
            cadence: it.recurrence_cadence || "recurring",
            responsible_party: it.responsibility_owner || it.owner || "Vendor",
            owner: it.responsibility_owner?.toUpperCase() === "CLIENT" ? "CLIENT" : "VENDOR",
            proposed_next_occurrence: it.estimated_deadline || it.deadline,
            source_locator: it.source_section || it.source_locator,
            source_quotation: it.evidence_text || it.description,
            current_status: it.completion_status || "ACTIVE",
          });
        }
      }
    });

    return list;
  }, [commitments, scopeItems]);

  const recurringCount = allCommitments.filter(
    (c) => c.commitment_type?.toUpperCase() === "RECURRING" || c.frequency || c.cadence
  ).length;

  const slaCount = allCommitments.filter(
    (c) => c.commitment_type?.toUpperCase().includes("TRIGGER") || c.sla_duration || c.trigger_event
  ).length;

  const filteredCommitments = useMemo(() => {
    if (activeFilter === "ALL") return allCommitments;
    if (activeFilter === "RECURRING") {
      return allCommitments.filter(
        (c) => c.commitment_type?.toUpperCase() === "RECURRING" || (!c.sla_duration && (c.frequency || c.cadence))
      );
    }
    if (activeFilter === "SLA") {
      return allCommitments.filter(
        (c) => c.commitment_type?.toUpperCase().includes("TRIGGER") || c.sla_duration || c.trigger_event
      );
    }
    if (activeFilter === "CLIENT") {
      return allCommitments.filter(
        (c) => (c.owner || c.responsible_party || "").toUpperCase().includes("CLIENT") ||
               (c.owner || c.responsible_party || "").toUpperCase().includes("CUSTOMER")
      );
    }
    if (activeFilter === "VENDOR") {
      return allCommitments.filter(
        (c) => (c.owner || c.responsible_party || "").toUpperCase().includes("VENDOR") ||
               (c.owner || c.responsible_party || "").toUpperCase().includes("INTERNAL")
      );
    }
    return allCommitments;
  }, [allCommitments, activeFilter]);

  if (allCommitments.length === 0) {
    return null;
  }

  const getFrequencyBadge = (c: ContractCommitment) => {
    const freq = (c.frequency || c.cadence || (c.sla_duration ? `${c.sla_duration} Days SLA` : "Contractual")).toUpperCase();
    if (freq.includes("WEEKLY")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-purple-500/15 border border-purple-500/30 text-purple-400">
          <Repeat className="w-3 h-3" />
          Weekly
        </span>
      );
    }
    if (freq.includes("FORTNIGHT")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-teal-500/15 border border-teal-500/30 text-teal-400">
          <Repeat className="w-3 h-3" />
          Fortnightly
        </span>
      );
    }
    if (freq.includes("MONTH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-amber-500/15 border border-amber-500/30 text-amber-400">
          <Repeat className="w-3 h-3" />
          Monthly
        </span>
      );
    }
    if (c.sla_duration || c.trigger_event || freq.includes("TRIGGER") || freq.includes("EVENT")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-rose-500/15 border border-rose-500/30 text-rose-400">
          <Clock className="w-3 h-3" />
          {c.sla_duration ? `${c.sla_duration} Working Days SLA` : "Trigger SLA"}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-blue-500/15 border border-blue-500/30 text-blue-400">
        <Sparkles className="w-3 h-3" />
        {freq}
      </span>
    );
  };

  const getOwnerBadge = (c: ContractCommitment) => {
    const owner = (c.owner || c.responsible_party || "").toUpperCase();
    if (owner.includes("CLIENT") || owner.includes("CUSTOMER")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/20">
          <Users className="w-3 h-3" />
          Client Responsibility
        </span>
      );
    }
    if (owner.includes("JOINT") || owner.includes("COMMITTEE") || owner.includes("BOTH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
          <Users className="w-3 h-3" />
          Joint Obligation
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20">
        <Users className="w-3 h-3" />
        Vendor Delivery
      </span>
    );
  };

  return (
    <div className="mb-8 rounded-2xl bg-surface/90 border border-border-subtle shadow-md overflow-hidden transition-all duration-300">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-gradient-to-r from-surface-elevated via-surface to-surface border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-accent/15 border border-accent/25 text-accent shadow-sm">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-text-primary tracking-tight">
                Contractual & Recurring Commitments
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-accent/20 border border-accent/30 text-accent">
                {allCommitments.length} Obligations
              </span>
              {recurringCount > 0 && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-500/10 border border-purple-500/25 text-purple-400">
                  <Repeat className="w-2.5 h-2.5" />
                  {recurringCount} Recurring
                </span>
              )}
              {slaCount > 0 && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 border border-rose-500/25 text-rose-400">
                  <Clock className="w-2.5 h-2.5" />
                  {slaCount} Trigger SLA
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Governance meeting cadences, stakeholder status reports, and legally enforceable turnaround SLAs.
            </p>
          </div>
        </div>

        {/* Filter Pills & Toggle */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-surface border border-border-subtle text-[11px] font-medium">
            <button
              onClick={() => setActiveFilter("ALL")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                activeFilter === "ALL"
                  ? "bg-accent text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              All ({allCommitments.length})
            </button>
            <button
              onClick={() => setActiveFilter("RECURRING")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                activeFilter === "RECURRING"
                  ? "bg-purple-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Recurring ({recurringCount})
            </button>
            <button
              onClick={() => setActiveFilter("SLA")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                activeFilter === "SLA"
                  ? "bg-rose-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              SLA Clocks ({slaCount})
            </button>
            <button
              onClick={() => setActiveFilter("CLIENT")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                activeFilter === "CLIENT"
                  ? "bg-amber-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Client
            </button>
            <button
              onClick={() => setActiveFilter("VENDOR")}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                activeFilter === "VENDOR"
                  ? "bg-blue-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Vendor
            </button>
          </div>

          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface hover:bg-surface-elevated border border-border-subtle text-xs text-text-muted hover:text-text-primary transition-all"
            title={isExpanded ? "Collapse section" : "Expand section"}
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Collapse</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Expand</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body: Cards Grid */}
      {isExpanded && (
        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCommitments.map((commitment, idx) => {
              const title = commitment.title || commitment.name || commitment.commitment_name || "Contract Commitment";
              const nextDate = commitment.proposed_next_occurrence || commitment.deadline;
              const hasDate = nextDate && nextDate !== "ON_TRIGGER" && !isNaN(Date.parse(nextDate));
              const isTrigger = commitment.sla_duration || commitment.trigger_event || nextDate === "ON_TRIGGER";

              return (
                <div
                  key={commitment.commitment_id || commitment.candidate_id || `comm_${idx}`}
                  className="flex flex-col justify-between rounded-xl p-4 bg-surface-elevated/40 hover:bg-surface-elevated border border-border-subtle hover:border-accent/40 transition-all duration-200 group shadow-xs"
                >
                  {/* Card Header Badges */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      {getFrequencyBadge(commitment)}
                      {getOwnerBadge(commitment)}
                    </div>

                    {/* Title */}
                    <h3 className="text-sm font-bold text-text-primary group-hover:text-accent transition-colors line-clamp-1">
                      {title}
                    </h3>

                    {/* Description or excerpt */}
                    {commitment.description && (
                      <p className="text-xs text-text-muted mt-1.5 line-clamp-2 leading-relaxed">
                        {commitment.description}
                      </p>
                    )}
                  </div>

                  {/* Highlighted Deadline / Cadence Box */}
                  <div className="mt-4 pt-3 border-t border-border-subtle/70">
                    {hasDate ? (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-surface/80 border border-border-subtle">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-accent shrink-0" />
                          <div>
                            <span className="text-[10px] uppercase font-bold text-text-muted block">Next Occurrence</span>
                            <span className="text-xs font-bold text-text-primary">
                              {formatDate(nextDate)}
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          Scheduled
                        </span>
                      </div>
                    ) : isTrigger ? (
                      <div className="flex flex-col gap-1 p-2 rounded-lg bg-rose-500/5 border border-rose-500/20">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span className="text-[11px] font-bold text-rose-300">
                              {commitment.sla_duration ? `${commitment.sla_duration} Working Days Turnaround` : "Event Trigger SLA"}
                            </span>
                          </div>
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                            Deemed Accepted
                          </span>
                        </div>
                        {commitment.consequence && (
                          <p className="text-[10px] text-text-muted leading-tight mt-0.5">
                            {commitment.consequence}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-surface/80 border border-border-subtle">
                        <Repeat className="w-4 h-4 text-purple-400 shrink-0" />
                        <div>
                          <span className="text-[10px] uppercase font-bold text-text-muted block">Cadence</span>
                          <span className="text-xs font-bold text-text-primary">
                            {(commitment.cadence || commitment.frequency || "Regular Contract Interval").toUpperCase()}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Metadata Footer: Responsible Party & Contract Locator */}
                    <div className="flex items-center justify-between mt-2.5 text-[10px] text-text-muted">
                      <span className="truncate max-w-[170px]" title={commitment.responsible_party}>
                        By: <span className="font-semibold text-text-primary">{commitment.responsible_party || "Project Team"}</span>
                      </span>
                      {commitment.source_locator && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-text-muted hover:text-accent font-mono">
                          <FileText className="w-3 h-3" />
                          {commitment.source_locator}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
