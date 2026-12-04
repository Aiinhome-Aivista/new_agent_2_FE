import React, { useState, useMemo } from "react";
import {
  Calendar,
  Clock,
  Repeat,
  Users,
  FileText,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  CalendarDays,
  Search,
  X,
  Maximize2,
  Minimize2,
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
  const [isHeightExpanded, setIsHeightExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState<"ALL" | "RECURRING" | "SLA" | "CLIENT" | "VENDOR">("ALL");

  const isSlaCommitment = (c: ContractCommitment) =>
    Boolean(
      c.commitment_type?.toUpperCase().includes("TRIGGER") ||
        c.sla_duration ||
        c.trigger_event ||
        (c.proposed_next_occurrence || c.deadline) === "ON_TRIGGER",
    );

  const isRecurringCommitment = (c: ContractCommitment) =>
    !isSlaCommitment(c) &&
    Boolean(c.commitment_type?.toUpperCase() === "RECURRING" || c.frequency || c.cadence);

  const isClientCommitment = (c: ContractCommitment) => {
    const owner = (c.owner || c.responsible_party || "").toUpperCase();
    return owner.includes("CLIENT") || owner.includes("CUSTOMER");
  };

  const isVendorCommitment = (c: ContractCommitment) => {
    const owner = (c.owner || c.responsible_party || "").toUpperCase();
    return owner.includes("VENDOR") || owner.includes("INTERNAL");
  };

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

  const recurringCount = allCommitments.filter(isRecurringCommitment).length;
  const slaCount = allCommitments.filter(isSlaCommitment).length;
  const clientCount = allCommitments.filter(isClientCommitment).length;
  const vendorCount = allCommitments.filter(isVendorCommitment).length;

  const filteredCommitments = useMemo(() => {
    let base = allCommitments;
    if (activeFilter === "RECURRING") base = allCommitments.filter(isRecurringCommitment);
    else if (activeFilter === "SLA") base = allCommitments.filter(isSlaCommitment);
    else if (activeFilter === "CLIENT") base = allCommitments.filter(isClientCommitment);
    else if (activeFilter === "VENDOR") base = allCommitments.filter(isVendorCommitment);

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((c) => {
      const haystack = `${c.title || ""} ${c.name || ""} ${c.commitment_name || ""} ${c.description || ""} ${c.responsible_party || ""} ${c.source_locator || ""} ${c.frequency || ""} ${c.cadence || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [allCommitments, activeFilter, searchQuery]);

  if (allCommitments.length === 0) {
    return null;
  }

  const getFrequencyBadge = (c: ContractCommitment) => {
    const freq = (c.frequency || c.cadence || (c.sla_duration ? `${c.sla_duration} Days SLA` : "Contractual")).toUpperCase();
    if (freq.includes("WEEKLY")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-purple-100 dark:bg-purple-500/15 border border-purple-300 dark:border-purple-500/30 text-purple-700 dark:text-purple-400">
          <Repeat className="w-3 h-3" />
          Weekly
        </span>
      );
    }
    if (freq.includes("FORTNIGHT")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-teal-100 dark:bg-teal-500/15 border border-teal-300 dark:border-teal-500/30 text-teal-700 dark:text-teal-400">
          <Repeat className="w-3 h-3" />
          Fortnightly
        </span>
      );
    }
    if (freq.includes("MONTH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-amber-100 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-400">
          <Repeat className="w-3 h-3" />
          Monthly
        </span>
      );
    }
    if (c.sla_duration || c.trigger_event || freq.includes("TRIGGER") || freq.includes("EVENT")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-rose-100 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-400">
          <Clock className="w-3 h-3" />
          {c.sla_duration ? `${c.sla_duration} Working Days SLA` : "Trigger SLA"}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-blue-100 dark:bg-blue-500/15 border border-blue-300 dark:border-blue-500/30 text-blue-700 dark:text-blue-400">
        <Sparkles className="w-3 h-3" />
        {freq}
      </span>
    );
  };

  const getOwnerBadge = (c: ContractCommitment) => {
    const owner = (c.owner || c.responsible_party || "").toUpperCase();
    if (owner.includes("CLIENT") || owner.includes("CUSTOMER")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/20">
          <Users className="w-3 h-3" />
          Client Responsibility
        </span>
      );
    }
    if (owner.includes("JOINT") || owner.includes("COMMITTEE") || owner.includes("BOTH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/20">
          <Users className="w-3 h-3" />
          Joint Obligation
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-100 dark:bg-blue-500/10 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-500/20">
        <Users className="w-3 h-3" />
        Vendor Delivery
      </span>
    );
  };

  return (
    <div className="mb-8 rounded-2xl bg-bg-card border border-border-subtle shadow-md overflow-hidden transition-all duration-300">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 bg-slate-50/70 dark:bg-white/[0.02] border-b border-border-subtle">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-orange-100 dark:bg-[#FF5A14]/15 border border-orange-300 dark:border-[#FF5A14]/30 text-[#FF5A14] shadow-sm">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-text-primary tracking-tight">
                Contractual & Recurring Commitments
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-orange-100 dark:bg-[#FF5A14]/20 border border-orange-300 dark:border-[#FF5A14]/30 text-[#FF5A14]">
                {allCommitments.length} Obligations
              </span>
              {recurringCount > 0 && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 dark:bg-purple-500/10 border border-purple-300 dark:border-purple-500/25 text-purple-700 dark:text-purple-400">
                  <Repeat className="w-2.5 h-2.5" />
                  {recurringCount} Recurring
                </span>
              )}
              {slaCount > 0 && (
                <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/25 text-rose-700 dark:text-rose-400">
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
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-border-subtle text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setActiveFilter("ALL")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                activeFilter === "ALL"
                  ? "bg-[#FF5A14] text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              All ({allCommitments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("RECURRING")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                activeFilter === "RECURRING"
                  ? "bg-purple-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Recurring ({recurringCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("SLA")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                activeFilter === "SLA"
                  ? "bg-rose-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              SLA Clocks ({slaCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("CLIENT")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                activeFilter === "CLIENT"
                  ? "bg-amber-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Client ({clientCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter("VENDOR")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                activeFilter === "VENDOR"
                  ? "bg-blue-600 text-white font-bold shadow-xs"
                  : "text-text-muted hover:text-text-primary"
              }`}
            >
              Vendor ({vendorCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-bg-hover border border-border-subtle text-xs text-text-muted hover:text-text-primary transition-all cursor-pointer"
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

      {/* Body: Search + Scrollable Cards Grid */}
      {isExpanded && (
        <div className="p-5 space-y-4">
          {allCommitments.length > 4 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search commitments, owner, cadence..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-[#FF5A14]"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px] text-text-muted">
                <span>
                  Showing <strong className="text-text-primary">{filteredCommitments.length}</strong> of{" "}
                  <strong className="text-text-primary">{allCommitments.length}</strong>
                </span>
                {filteredCommitments.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setIsHeightExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-bg-hover border border-border-subtle text-[11px] text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >
                    {isHeightExpanded ? (
                      <>
                        <Minimize2 className="w-3 h-3" />
                        Fixed Height
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3 h-3" />
                        Show All
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredCommitments.length === 0 ? (
            <div className="py-8 text-center rounded-xl border border-dashed border-border-subtle bg-slate-50/50 dark:bg-white/[0.02]">
              <p className="text-xs text-text-muted">No commitments match the selected filter.</p>
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("ALL");
                  setSearchQuery("");
                }}
                className="mt-2 px-3 py-1 rounded-lg text-[11px] font-semibold bg-orange-100 dark:bg-[#FF5A14]/15 text-[#FF5A14] hover:bg-orange-200 dark:hover:bg-[#FF5A14]/25 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 ${
                !isHeightExpanded && filteredCommitments.length > 6
                  ? "max-h-[460px] overflow-y-auto pr-2 custom-scrollbar"
                  : ""
              }`}
            >
              {filteredCommitments.map((commitment, idx) => {
                const cardKey = commitment.commitment_id || commitment.candidate_id || `comm_${idx}`;
                const title = commitment.title || commitment.name || commitment.commitment_name || "Contract Commitment";
                const nextDate = commitment.proposed_next_occurrence || commitment.deadline;
                const hasDate = nextDate && nextDate !== "ON_TRIGGER" && !isNaN(Date.parse(nextDate));
                const isTrigger = isSlaCommitment(commitment);
                const isCardExpanded = !!expandedCards[cardKey];
                const hasLongDesc = Boolean(commitment.description && commitment.description.length > 105);

                return (
                  <div
                    key={cardKey}
                    className="flex flex-col justify-between rounded-xl p-4 bg-bg-panel hover:bg-bg-hover/60 border border-border-subtle hover:border-[#FF5A14]/40 transition-all duration-200 group shadow-xs"
                  >
                    {/* Card Header Badges */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        {getFrequencyBadge(commitment)}
                        {getOwnerBadge(commitment)}
                      </div>

                      {/* Title */}
                      <h3 className="text-sm font-bold text-text-primary group-hover:text-[#FF5A14] transition-colors line-clamp-1" title={title}>
                        {title}
                      </h3>

                      {/* Description or excerpt */}
                      {commitment.description && (
                        <div className="mt-1.5">
                          <p className={`text-xs text-text-muted leading-relaxed ${isCardExpanded ? "" : "line-clamp-2"}`}>
                            {commitment.description}
                          </p>
                          {hasLongDesc && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCards((prev) => ({ ...prev, [cardKey]: !isCardExpanded }))
                              }
                              className="mt-1 text-[10px] font-semibold text-[#FF5A14] hover:underline cursor-pointer"
                            >
                              {isCardExpanded ? "Show less" : "Read more"}
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                  {/* Highlighted Deadline / Cadence Box */}
                  <div className="mt-4 pt-3 border-t border-border-subtle/70">
                    {hasDate ? (
                      <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle">
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#FF5A14] shrink-0" />
                          <div>
                            <span className="text-[10px] uppercase font-bold text-text-muted block">Next Occurrence</span>
                            <span className="text-xs font-bold text-text-primary">
                              {formatDate(nextDate)}
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          Scheduled
                        </span>
                      </div>
                    ) : isTrigger ? (
                      <div className="flex flex-col gap-1 p-2 rounded-lg bg-rose-50 dark:bg-rose-500/5 border border-rose-200 dark:border-rose-500/20">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                            <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                              {commitment.sla_duration ? `${commitment.sla_duration} Working Days Turnaround` : "Event Trigger SLA"}
                            </span>
                          </div>
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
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
                      <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle">
                        <Repeat className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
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
                        <span className="inline-flex items-center gap-1 text-[10px] text-text-muted hover:text-[#FF5A14] font-mono">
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
          )}
        </div>
      )}
    </div>
  );
};
