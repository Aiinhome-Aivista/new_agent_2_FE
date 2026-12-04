import React, { useState } from "react";
import { Plus, Download, Search, Info, Edit, Trash2, MapPin, ExternalLink, ShieldAlert, ArrowRight, CornerDownRight, CheckCircle2, FileText, AlertTriangle, Clock, XCircle, CheckCheck, X, ChevronDown, ChevronUp } from "lucide-react";
import apiClient from "../../api/apiClient";
import { API_ENDPOINTS } from "../../api/endpoints";

export interface BaselineScopeItemsProps {
  user: any;
  project: any;
  baseline: any;
  showExportDropdown: boolean;
  setShowExportDropdown: (show: boolean) => void;
  handleExportWord: () => void;
  handleExportPDF: () => void;
  
  setShowAddItemModal: (show: boolean) => void;
  setShowExtractModal: (show: boolean) => void;
  inScopeItems: any[];
  getItemVersion: (itemId: number) => any;
  formatDate: (dateStr: string | null | undefined) => string;
  outOfScopeItems: any[];
  pendingReviewItems?: any[];
  contextualRecords?: any[];
  governanceObligations?: any[];
  setDeletingItemId: (id: number | null) => void;
  onOpenScheduleModal?: (item: any) => void;
  onRefreshBaseline?: () => void;
}

const getConfidencePercent = (item: any): number => {
  const raw = item?.confidence ?? item?.confidence_score ?? item?.deadline_confidence;
  if (typeof raw === "number" && !isNaN(raw)) {
    return Math.round(raw > 1 ? raw : raw * 100);
  }
  if (typeof raw === "string") {
    const parsed = parseFloat(raw);
    if (!isNaN(parsed)) {
      return Math.round(parsed > 1 ? parsed : parsed * 100);
    }
    const upper = raw.toUpperCase();
    if (upper.includes("HIGH")) return 85;
    if (upper.includes("MED")) return 75;
    if (upper.includes("LOW")) return 60;
  }
  return 85;
};

const renderExtractionDetails = (item: any) => {
  const quote = item.evidence_text || item.source_quotation || item.parsed_plan_assumptions?.source_quotation || item.raw_text;
  const location = item.source_section || item.source_locator || item.parsed_plan_assumptions?.source_locator;
  const reasoning = item.description || item.deadline_rationale || item.estimation_basis || item.parsed_plan_assumptions?.rationale;
  const clause = item.scope_item_normalized || item.name || "Scope deliverable identified from contract schedule.";

  return (
    <div className="mt-3 space-y-3 p-3 bg-bg-card/60 rounded-lg border border-border-strong/40">
      {quote && (
        <div>
          <h5 className="text-[10px] font-bold text-text-muted mb-1 uppercase tracking-wider flex items-center justify-between">
            <span>Contract Evidence / Quote</span>
            {location && (
              <span className="font-mono text-[9px] text-cyan-400">
                Location: {location}
              </span>
            )}
          </h5>
          <p className="text-xs text-text-secondary italic leading-relaxed">
            {`"${quote}"`}
          </p>
        </div>
      )}

      {reasoning && (
        <div>
          <h5 className="text-[10px] font-bold text-text-muted mb-1 uppercase tracking-wider">
            AI Reasoning / Scope Details
          </h5>
          <p className="text-xs text-text-secondary leading-relaxed">
            {reasoning}
          </p>
        </div>
      )}

      <div>
        <h5 className="text-[10px] font-bold text-text-muted mb-1 uppercase tracking-wider flex items-center justify-between">
          <span>Identified Contract Clause</span>
          {!quote && location && (
            <span className="font-mono text-[9px] text-cyan-400">
              Location: {location}
            </span>
          )}
        </h5>
        <p className="text-xs text-text-secondary font-serif italic">
          {clause}
        </p>
      </div>
    </div>
  );
};

export const BaselineScopeItems: React.FC<BaselineScopeItemsProps> = ({
  user,
  project,
  baseline,
  showExportDropdown,
  setShowExportDropdown,
  handleExportWord,
  handleExportPDF,
  
  setShowAddItemModal,
  setShowExtractModal,
  inScopeItems,
  getItemVersion,
  formatDate,
  outOfScopeItems,
  pendingReviewItems = [],
  contextualRecords = [],
  governanceObligations = [],
  setDeletingItemId,
  onOpenScheduleModal = () => {},
  onRefreshBaseline,
}) => {
  const [showContextualSection, setShowContextualSection] = useState(false);
  const [contextSearch, setContextSearch] = useState("");
  const [contextTab, setContextTab] = useState<"ALL" | "GOVERNANCE" | "CONTEXTUAL">("ALL");
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [resolvingAll, setResolvingAll] = useState(false);

  const handleResolveItem = async (itemId: number, action: "EXCLUDE" | "ACCEPT" | "DELETE") => {
    if (!project?.id) return;
    setResolvingId(itemId);
    try {
      const res = await apiClient.patch(API_ENDPOINTS.BASELINE.ITEM_REVIEW(project.id, itemId), { action });
      if (res.data.success && onRefreshBaseline) {
        onRefreshBaseline();
      }
    } catch (err) {
      console.error("Failed to resolve review item:", err);
    } finally {
      setResolvingId(null);
    }
  };

  const handleResolveAll = async (action: "EXCLUDE" | "ACCEPT" = "EXCLUDE") => {
    if (!project?.id) return;
    setResolvingAll(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.BASELINE.RESOLVE_ALL_REVIEW(project.id, action));
      if (res.data.success && onRefreshBaseline) {
        onRefreshBaseline();
      }
    } catch (err) {
      console.error("Failed to resolve all review items:", err);
    } finally {
      setResolvingAll(false);
    }
  };
  return (
    <>
            <div className="mb-12 border-b border-border-subtle"></div>

            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold">Scope Items Baseline</h2>
              <div className="flex items-center gap-3">
                {(user?.role === "ADMIN" ||
                  user?.role === "ENGAGEMENT_MANAGER") &&
                  project?.monitoring_status !== "CLOSED" && (
                    <button
                      onClick={() => setShowAddItemModal(true)}
                      className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-md flex items-center gap-2 cursor-pointer transition-all shadow-md text-xs font-semibold"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Scope Item</span>
                    </button>
                  )}
                {baseline && (
                  <div className="relative">
                    <button
                      onClick={() => setShowExportDropdown(!showExportDropdown)}
                      className="px-4 py-2 bg-bg-hover hover:bg-bg-hover text-text-primary border border-border-strong hover:border-border-strong rounded-md flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export</span>
                    </button>
                    {showExportDropdown && (
                      <>
                        <div
                          className="fixed inset-0 z-10"
                          onClick={() => setShowExportDropdown(false)}
                        ></div>
                        <div className="absolute right-0 mt-2 w-48 bg-bg-card border border-border-strong rounded-lg shadow-xl py-1 z-25 animate-fadeIn">
                          <button
                            onClick={() => {
                              handleExportWord();
                              setShowExportDropdown(false);
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm text-text-primary hover:bg-bg-hover hover:text-text-primary transition-colors flex items-center gap-2.5 cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                            <span>Word Document (.doc)</span>
                          </button>
                          <button
                            onClick={() => {
                              handleExportPDF();
                              setShowExportDropdown(false);
                            }}
                            className="w-full text-left px-4 py-2.5 text-sm text-text-primary hover:bg-bg-hover hover:text-text-primary transition-colors flex items-center gap-2.5 cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                            <span>PDF Report</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Pending Review Gate Section (if any uncertain items) */}
            {pendingReviewItems && pendingReviewItems.length > 0 && (
              <div className="mb-10 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-6 shadow-xl backdrop-blur-md">
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-amber-500/20">
                  <div className="flex items-center gap-3">
                    <span className="p-2 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-400">
                      <AlertTriangle className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-bold text-amber-400 tracking-tight flex items-center gap-2">
                        Pending Review Gate
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 font-semibold">
                          Approval Blocker
                        </span>
                      </h3>
                      <p className="text-xs text-text-muted mt-0.5">
                        These items require Engagement Manager / Legal review and sign-off before baseline lock.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(user?.role === "ADMIN" || user?.role === "ENGAGEMENT_MANAGER") && (
                      <button
                        type="button"
                        onClick={() => handleResolveAll("EXCLUDE")}
                        disabled={resolvingAll}
                        className="px-3 py-1 text-xs font-semibold bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 rounded-lg border border-amber-300 dark:border-amber-500/40 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                        title="Resolve all pending review items as Out of Scope / Legal clauses to unblock baseline approval"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300" />
                        {resolvingAll ? "Resolving..." : "Exclude All as Legal Terms"}
                      </button>
                    )}
                    <span className="px-3 py-1 text-xs font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded-full border border-amber-300 dark:border-amber-500/40">
                      {pendingReviewItems.length} Pending
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pendingReviewItems.map((item: any, idx: number) => {
                    const itemId = item.id;
                    const isBusy = resolvingId === itemId || resolvingAll;
                    return (
                      <div
                        key={item.candidate_id || item.id || idx}
                        className="p-4 bg-bg-card/70 border border-amber-500/30 rounded-xl flex flex-col justify-between shadow-sm"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
                              {item.candidate_id || `item_${idx}`}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400">
                              PENDING_REVIEW
                            </span>
                          </div>
                          <h4 className="font-bold text-sm text-text-primary mb-2">
                            {item.name || item.scope_item_normalized}
                          </h4>
                          <div className="p-2.5 bg-amber-50 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-500/20 rounded-lg text-xs text-amber-900 dark:text-amber-200/90 mb-3 italic">
                            <span className="font-bold not-italic text-[10px] block uppercase text-amber-700 dark:text-amber-400 mb-0.5">Review Reason</span>
                            {item.review_reason || item.description || "Contractual ambiguity requires EM/Legal clarification"}
                          </div>
                          {item.source_quotation && (
                            <p className="text-[11px] text-text-muted italic line-clamp-2">
                              "{item.source_quotation}"
                            </p>
                          )}
                        </div>
                        <div>
                          <div className="mt-3 pt-2 border-t border-border-subtle/50 text-[10px] text-text-muted flex justify-between">
                            <span>Locator: {item.source_locator || "N/A"}</span>
                            <span>Scope: UNCERTAIN</span>
                          </div>

                          {(user?.role === "ADMIN" || user?.role === "ENGAGEMENT_MANAGER") && itemId && (
                            <div className="mt-3 pt-2.5 border-t border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleResolveItem(itemId, "EXCLUDE")}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 text-[11px] font-semibold rounded bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-200 dark:hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  title="Exclude from project build scope (classified as legal clause / out of scope)"
                                >
                                  <XCircle className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                  Exclude (Legal)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResolveItem(itemId, "ACCEPT")}
                                  disabled={isBusy}
                                  className="px-2.5 py-1 text-[11px] font-semibold rounded bg-emerald-100 dark:bg-emerald-500/20 hover:bg-emerald-200 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  title="Accept as active in-scope deliverable"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                                  Accept (In Scope)
                                </button>
                              </div>
                              <button
                                onClick={() => handleResolveItem(itemId, "DELETE")}
                                disabled={isBusy}
                                className="p-1 text-text-muted hover:text-red-400 rounded hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                                title="Delete this item completely"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
              {/* Left Column - In Scope */}
              <div className="flex flex-col bg-bg-card/30 backdrop-blur-md rounded-2xl p-6 border border-border-subtle/80 shadow-2xl">
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-border-subtle">
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-3.5 w-3.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
                    </span>
                    <h3 className="text-lg font-bold text-text-primary tracking-tight">
                      In-Scope Work Items
                    </h3>
                  </div>
                  <span className="px-3 py-1 text-xs font-semibold bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 rounded-full border border-emerald-300 dark:border-emerald-500/20 shadow-sm">
                    {inScopeItems.length} work {inScopeItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                {inScopeItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed border-border-subtle rounded-xl bg-bg-hover">
                    <p className="text-text-muted text-sm">
                      No in-scope items identified.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 flex-1 max-h-[750px] overflow-y-auto pr-2 custom-scrollbar">
                    {inScopeItems.map((item: any) => (
                      <div
                        key={item.id}
                        className="group p-5 bg-bg-hover/60 hover:bg-bg-hover/90 rounded-xl border border-border-strong/60 hover:border-emerald-500/30 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col justify-between min-h-[160px]"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-2 mb-2">
                            <h4 className="font-bold text-lg text-text-primary group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-colors flex items-center gap-2">
                              {item.scope_item_normalized || item.name}
                              {item.completion_status === "COMPLETED" && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/30">
                                  COMPLETED
                                </span>
                              )}
                            </h4>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {(() => {
                                const versionLabel = getItemVersion(
                                  item.source_document_id,
                                );
                                if (!versionLabel) return null;
                                return (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/30 shadow-xs">
                                    {versionLabel}
                                  </span>
                                );
                              })()}
                              {(user?.role === "ADMIN" ||
                                user?.role === "ENGAGEMENT_MANAGER") &&
                                project?.monitoring_status !== "CLOSED" && (
                                  <>
                                    {item.completion_status === "COMPLETED" && (
                                      <div
                                        title="Completed"
                                        className="p-1.5 rounded-lg flex-shrink-0 border text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/20"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      </div>
                                    )}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeletingItemId(item.id);
                                      }}
                                      title="Delete scope item"
                                      className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-white bg-rose-100 dark:bg-rose-950/30 hover:bg-rose-600 border border-rose-200 dark:border-rose-500/20 rounded-lg transition-colors cursor-pointer flex-shrink-0 shadow-xs"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                            </div>
                          </div>
                          <details className="mt-3 mb-4 group cursor-pointer">
                            <summary className="text-xs font-bold text-text-muted uppercase tracking-wider hover:text-text-primary transition-colors list-none flex items-center">
                              <span className="mr-1.5 transition-transform group-open:rotate-90 text-[10px]">
                                ▶
                              </span>
                              AI Extraction Details
                            </summary>
                            {renderExtractionDetails(item)}
                          </details>

                          {item.status_change_tag && (
                            <div className="mb-4 p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                              <p className="text-amber-500 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {item.status_change_tag}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 mt-auto pt-3 border-t border-border-strong/20">
                          {/* Milestone & Deadline Row */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {item.milestone && (
                              <span className="text-blue-700 dark:text-blue-300 font-semibold bg-blue-50 dark:bg-blue-950/45 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800/30 flex items-center gap-1 shadow-xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                                {item.milestone}
                              </span>
                            )}
                            {item.deadline_text && (
                              <span
                                className="text-purple-700 dark:text-purple-300 font-semibold bg-purple-50 dark:bg-purple-950/45 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800/30 flex items-center gap-1 shadow-xs"
                                title={
                                  item.deadline
                                    ? formatDate(item.deadline)
                                    : "Unnormalized"
                                }
                              >
                                <Clock className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                                {item.deadline_text}
                              </span>
                            )}
                            {item.milestone || item.deadline ? (
                              <button
                                type="button"
                                onClick={() => onOpenScheduleModal(item)}
                                title="Edit milestone & target date"
                                className="p-1 hover:bg-bg-hover text-text-muted hover:text-cyan-600 dark:hover:text-cyan-400 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit className="w-3 h-3" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenScheduleModal(item)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 border border-cyan-200 dark:border-cyan-800/30 transition-all shadow-xs cursor-pointer"
                                title="Schedule deliverable onto the interactive timeline"
                              >
                                <Plus className="w-3 h-3 text-cyan-500" /> Add to Timeline
                              </button>
                            )}
                            {item.extraction_method && (
                              <span className="text-text-muted font-medium text-[10px] bg-bg-hover px-1.5 py-0.5 rounded ml-auto border border-border-subtle/50">
                                By: {item.extraction_method}
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-semibold text-emerald-800 dark:text-emerald-400 px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/40 rounded border border-emerald-300 dark:border-emerald-800/30 shadow-xs">
                              {item.scope_type}
                            </span>
                            <span className="text-text-muted font-medium">
                              Confidence: {getConfidencePercent(item)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column - Out of Scope */}
              <div className="flex flex-col bg-bg-card/30 backdrop-blur-md rounded-2xl p-6 border border-border-subtle/80 shadow-2xl">
                <div className="flex items-center justify-between pb-4 mb-5 border-b border-border-subtle">
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-3.5 w-3.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-500"></span>
                    </span>
                    <h3 className="text-lg font-bold text-text-primary tracking-tight">
                      Out-of-Scope Exclusions
                    </h3>
                  </div>
                  <span className="px-3 py-1 text-xs font-semibold bg-rose-100 dark:bg-rose-500/10 text-rose-800 dark:text-rose-400 rounded-full border border-rose-300 dark:border-rose-500/20 shadow-sm">
                    {outOfScopeItems.length} {outOfScopeItems.length === 1 ? "clause" : "clauses"}
                  </span>
                </div>

                {outOfScopeItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed border-border-subtle rounded-xl bg-bg-hover">
                    <p className="text-text-muted text-sm">
                      No out-of-scope items identified.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 flex-1 max-h-[750px] overflow-y-auto pr-2 custom-scrollbar">
                    {outOfScopeItems.map((item: any) => (
                      <div
                        key={item.id}
                        className="group p-5 bg-bg-hover/60 hover:bg-bg-hover/90 rounded-xl border border-border-strong/60 hover:border-rose-500/30 shadow-md hover:shadow-xl transition-all duration-300 flex flex-col justify-between min-h-[160px]"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-2 mb-2">
                            <h4 className="font-bold text-lg text-text-primary group-hover:text-rose-600 dark:text-rose-300 transition-colors flex items-center gap-2">
                              {item.scope_item_normalized || item.name}
                              {item.completion_status === "COMPLETED" && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/30">
                                  COMPLETED
                                </span>
                              )}
                            </h4>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {(() => {
                                const versionLabel = getItemVersion(
                                  item.source_document_id,
                                );
                                if (!versionLabel) return null;
                                return (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/30 shadow-xs">
                                    {versionLabel}
                                  </span>
                                );
                              })()}
                              {(user?.role === "ADMIN" ||
                                user?.role === "ENGAGEMENT_MANAGER") &&
                                project?.monitoring_status !== "CLOSED" && (
                                  <>
                                    {item.completion_status === "COMPLETED" && (
                                      <div
                                        title="Completed"
                                        className="p-1.5 rounded-lg flex-shrink-0 border text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-500/20"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      </div>
                                    )}
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeletingItemId(item.id);
                                      }}
                                      title="Delete scope item"
                                      className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-white bg-rose-100 dark:bg-rose-950/30 hover:bg-rose-600 border border-rose-200 dark:border-rose-500/20 rounded-lg transition-colors cursor-pointer flex-shrink-0 shadow-xs"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                            </div>
                          </div>
                          <details className="mt-3 mb-4 group cursor-pointer">
                            <summary className="text-xs font-bold text-text-muted uppercase tracking-wider hover:text-text-primary transition-colors list-none flex items-center">
                              <span className="mr-1.5 transition-transform group-open:rotate-90 text-[10px]">
                                ▶
                              </span>
                              AI Extraction Details
                            </summary>
                            {renderExtractionDetails(item)}
                          </details>

                          {item.status_change_tag && (
                            <div className="mb-4 p-2 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                              <p className="text-amber-500 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {item.status_change_tag}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 mt-auto pt-3 border-t border-border-strong/20">
                          {/* Milestone & Deadline Row */}
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {item.milestone && (
                              <span className="text-blue-700 dark:text-blue-300 font-semibold bg-blue-50 dark:bg-blue-950/45 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800/30 flex items-center gap-1 shadow-xs">
                                <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                                {item.milestone}
                              </span>
                            )}
                            {item.deadline_text && (
                              <span
                                className="text-purple-700 dark:text-purple-300 font-semibold bg-purple-50 dark:bg-purple-950/45 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800/30 flex items-center gap-1 shadow-xs"
                                title={
                                  item.deadline
                                    ? formatDate(item.deadline)
                                    : "Unnormalized"
                                }
                              >
                                <Clock className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />
                                {item.deadline_text}
                              </span>
                            )}
                            {item.extraction_method && (
                              <span className="text-text-muted font-medium text-[10px] bg-bg-hover px-1.5 py-0.5 rounded ml-auto border border-border-subtle/50">
                                By: {item.extraction_method}
                              </span>
                            )}
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span
                              className={`font-semibold px-2.5 py-0.5 rounded border shadow-xs ${
                                item.scope_type === "OUT_OF_SCOPE"
                                  ? "text-rose-800 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800/30"
                                  : "text-blue-800 dark:text-blue-400 bg-blue-100 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800/30"
                              }`}
                            >
                              {item.scope_type}
                            </span>
                            <span className="text-text-muted font-medium">
                              Confidence: {getConfidencePercent(item)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Secondary Audit Drawer: Contract Governance & Background Context (Collapsed by default below actionable scope) */}
            {(contextualRecords.length > 0 || governanceObligations.length > 0) && (() => {
              const q = contextSearch.trim().toLowerCase();
              const matchesQuery = (rec: any) => {
                if (!q) return true;
                const text = `${rec.name || ""} ${rec.description || ""} ${rec.source_quotation || ""} ${rec.source_locator || ""}`.toLowerCase();
                return text.includes(q);
              };
              const filteredGov = governanceObligations.filter(matchesQuery);
              const filteredCtx = contextualRecords.filter(matchesQuery);

              return (
                <div className="mb-10 bg-bg-card/20 border border-border-subtle rounded-2xl p-5 shadow-md backdrop-blur-md">
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 cursor-pointer select-none"
                    onClick={() => setShowContextualSection(!showContextualSection)}
                  >
                    <div className="flex items-center gap-3">
                      <span className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400">
                        <FileText className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-text-primary tracking-tight">
                            Contract Reference & Governance Archive
                          </h3>
                          <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-text-muted rounded-full border border-border-subtle">
                            Non-Effort Audit Ledger
                          </span>
                        </div>
                        <p className="text-xs text-text-muted mt-0.5">
                          Non-billable governance rules, rosters, and background clauses preserved for contract audit traceability.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 rounded-full border border-indigo-200 dark:border-indigo-500/20">
                        {governanceObligations.length} Governance
                      </span>
                      <span className="px-2.5 py-1 text-[11px] font-semibold bg-cyan-100 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 rounded-full border border-cyan-200 dark:border-cyan-500/20">
                        {contextualRecords.length} Context
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-text-primary px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-border-subtle">
                        {showContextualSection ? (
                          <>
                            Hide <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Inspect <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {showContextualSection && (
                    <div className="mt-5 pt-5 border-t border-border-subtle space-y-4">
                      {/* Search & Category Filter Controls */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setContextTab("ALL")}
                            className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                              contextTab === "ALL"
                                ? "bg-[#FF5A14] text-white border-[#FF5A14]"
                                : "bg-slate-100 dark:bg-white/5 text-text-muted hover:text-text-primary border-border-subtle"
                            }`}
                          >
                            All ({filteredGov.length + filteredCtx.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setContextTab("GOVERNANCE")}
                            className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                              contextTab === "GOVERNANCE"
                                ? "bg-indigo-600 text-white border-indigo-500"
                                : "bg-slate-100 dark:bg-white/5 text-text-muted hover:text-text-primary border-border-subtle"
                            }`}
                          >
                            Governance ({filteredGov.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setContextTab("CONTEXTUAL")}
                            className={`px-3 py-1 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                              contextTab === "CONTEXTUAL"
                                ? "bg-cyan-600 text-white border-cyan-500"
                                : "bg-slate-100 dark:bg-white/5 text-text-muted hover:text-text-primary border-border-subtle"
                            }`}
                          >
                            Contextual Clauses ({filteredCtx.length})
                          </button>
                        </div>

                        <div className="relative w-full sm:w-72">
                          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={contextSearch}
                            onChange={(e) => setContextSearch(e.target.value)}
                            placeholder="Search clauses or committee rules..."
                            className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-[#FF5A14]"
                          />
                          {contextSearch && (
                            <button
                              onClick={() => setContextSearch("")}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          contextTab === "ALL" ? "md:grid-cols-2" : ""
                        } gap-5`}
                      >
                        {(contextTab === "ALL" || contextTab === "GOVERNANCE") && (
                          <div>
                            <h4 className="font-bold text-xs uppercase tracking-wider text-text-secondary mb-3 flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                              Governance Obligations ({filteredGov.length})
                            </h4>
                            {filteredGov.length === 0 ? (
                              <p className="text-xs text-text-muted italic py-6 text-center border border-dashed border-border-subtle rounded-xl">
                                No governance obligations match your search.
                              </p>
                            ) : (
                              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-2 custom-scrollbar">
                                {filteredGov.map((g: any, idx: number) => (
                                  <div
                                    key={g.candidate_id || g.id || idx}
                                    className="p-3 bg-bg-hover/50 border border-border-subtle rounded-xl text-xs space-y-1"
                                  >
                                    <div className="flex justify-between items-start gap-2">
                                      <span className="font-semibold text-text-primary">
                                        {g.name}
                                      </span>
                                      {g.source_locator && (
                                        <span className="text-[10px] text-text-muted font-mono shrink-0">
                                          {g.source_locator}
                                        </span>
                                      )}
                                    </div>
                                    {(g.description || g.source_quotation) && (
                                      <p className="text-text-muted text-[11px] leading-relaxed">
                                        {g.description || g.source_quotation}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {(contextTab === "ALL" || contextTab === "CONTEXTUAL") && (
                          <div>
                            <h4 className="font-bold text-xs uppercase tracking-wider text-text-secondary mb-3 flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-cyan-500"></span>
                              Contextual Contract Clauses ({filteredCtx.length})
                            </h4>
                            {filteredCtx.length === 0 ? (
                              <p className="text-xs text-text-muted italic py-6 text-center border border-dashed border-border-subtle rounded-xl">
                                No contextual clauses match your search.
                              </p>
                            ) : (
                              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-2 custom-scrollbar">
                                {filteredCtx.map((c: any, idx: number) => (
                                  <div
                                    key={c.candidate_id || c.id || idx}
                                    className="p-3 bg-bg-hover/50 border border-border-subtle rounded-xl text-xs space-y-1"
                                  >
                                    <div className="flex justify-between items-start gap-2">
                                      <span className="font-semibold text-text-primary">
                                        {c.name}
                                      </span>
                                      {c.source_locator && (
                                        <span className="text-[10px] text-text-muted font-mono shrink-0">
                                          {c.source_locator}
                                        </span>
                                      )}
                                    </div>
                                    {(c.description || c.source_quotation) && (
                                      <p className="text-text-muted text-[11px] leading-relaxed">
                                        {c.description || c.source_quotation}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
    </>
  );
};
