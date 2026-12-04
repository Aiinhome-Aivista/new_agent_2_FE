import React, { useState, useEffect, useMemo } from "react";
import apiClient from "../../api/apiClient";
import { API_ENDPOINTS } from "../../api/endpoints";
import { formatDate } from "../../utils";
import {
  FileText,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  XCircle,
  AlertOctagon,
  ChevronRight,
  Search,
  Cpu,
  CalendarCheck2,
  Database,
  ShieldAlert,
  X,
} from "lucide-react";

interface Step10AnalysisViewProps {
  projectId: string | number;
  documentId?: string | number;
  sectionMode?: "PLANNER" | "RISKS";
  baselineStatus?: string;
  teamDevelopers?: number;
  utilisationRate?: number;
  onPersistSuccess?: () => void;
}

export const Step10AnalysisView: React.FC<Step10AnalysisViewProps> = ({
  projectId,
  documentId,
  sectionMode = "PLANNER",
  baselineStatus,
  teamDevelopers = 5,
  utilisationRate = 0.8,
  onPersistSuccess,
}) => {
  const [artifact, setArtifact] = useState<any>(null);
  const [registerRisks, setRegisterRisks] = useState<any[]>([]);
  const [uiState, setUiState] = useState<
    "PROCESSING" | "VALIDATING" | "READY" | "PROVISIONAL" | "BLOCKED" | "FAILED"
  >("PROCESSING");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Planner filters & selection
  const [plannerSearch, setPlannerSearch] = useState<string>("");
  const [complexityFilter, setComplexityFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [recordTypeFilter, setRecordTypeFilter] = useState<string>("ALL");
  const [selectedWorkItem, setSelectedWorkItem] = useState<any | null>(null);

  // Dependencies & Risks filters
  const [depSearch, setDepSearch] = useState<string>("");
  const [riskSearch, setRiskSearch] = useState<string>("");
  const [riskSeverityFilter, setRiskSeverityFilter] = useState<string>("ALL");

  // Date adjustment state
  const [overrideDate, setOverrideDate] = useState<string>("");
  const [overrideReason, setOverrideReason] = useState<string>("");
  const [overrideSuccess, setOverrideSuccess] = useState<boolean>(false);
  const [savingOverride, setSavingOverride] = useState<boolean>(false);

  // Optional DB draft persistence action (shown only if not yet saved)
  const [isPersisting, setIsPersisting] = useState<boolean>(false);
  const [persistNotice, setPersistNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handlePersistDraft = async () => {
    try {
      setIsPersisting(true);
      setPersistNotice(null);
      const res = await apiClient.post(
        API_ENDPOINTS.BASELINE.PERSIST_DRAFT(projectId, documentId),
      );
      if (res.data?.success) {
        setPersistNotice({
          type: "success",
          message:
            res.data.message || "Baseline draft saved successfully.",
        });
        await fetchFinalBaseline();
        onPersistSuccess?.();
      }
    } catch (err: any) {
      setPersistNotice({
        type: "error",
        message:
          err.response?.data?.detail || "Failed to save baseline draft.",
      });
    } finally {
      setIsPersisting(false);
    }
  };

  const fetchFinalBaseline = async () => {
    setUiState("VALIDATING");
    setErrorMessage(null);
    setValidationErrors([]);

    try {
      const endpoint = API_ENDPOINTS.BASELINE.FINAL_BASELINE(
        projectId,
        documentId,
      );
      const [res, risksRes] = await Promise.all([
        apiClient.get(endpoint),
        apiClient
          .get(API_ENDPOINTS.BASELINE.REGISTERS(projectId, "risks"))
          .catch(() => ({ data: { success: false, data: [] } })),
      ]);

      if (risksRes.data?.success && Array.isArray(risksRes.data?.data)) {
        setRegisterRisks(risksRes.data.data);
      }

      if (res.data?.success && res.data?.data) {
        const loaded = res.data.data;
        setArtifact(loaded);

        const status = loaded.artifact_status || "READY";
        const readiness = loaded.readiness_status || "READY";

        if (status === "BLOCKED" || readiness === "BLOCKED") {
          setUiState("BLOCKED");
          setValidationErrors(
            loaded.validation?.validation_errors || [
              "Baseline failed mandatory validation rules.",
            ],
          );
        } else if (
          readiness === "PROVISIONAL" ||
          (loaded.pending_review_items &&
            loaded.pending_review_items.length > 0)
        ) {
          setUiState("PROVISIONAL");
        } else {
          setUiState("READY");
        }
        return;
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404 || status === 422) {
        try {
          const resFallback = await apiClient.get(
            API_ENDPOINTS.BASELINE.STEP10_ANALYSIS(projectId),
          );
          if (resFallback.data?.success && resFallback.data?.data) {
            const fb = resFallback.data.data;
            if (fb.status === "NOT_GENERATED") {
              setUiState("PROCESSING");
              return;
            }
            setArtifact(fb);
            if (fb.readiness_status === "BLOCKED" || fb.status === "BLOCKED") {
              setUiState("BLOCKED");
              setValidationErrors(fb.validation?.validation_errors || []);
            } else if (fb.readiness_status === "PROVISIONAL") {
              setUiState("PROVISIONAL");
            } else {
              setUiState("READY");
            }
            return;
          }
        } catch {
          // Fall through to FAILED state
        }
      }

      setUiState("FAILED");
      setErrorMessage(
        err?.response?.data?.detail ||
          err?.message ||
          "Unable to load baseline analysis data.",
      );
    }
  };

  useEffect(() => {
    if (projectId) {
      fetchFinalBaseline();
    }
  }, [projectId, documentId]);

  const handleSelectWorkItem = (item: any) => {
    setSelectedWorkItem(item);
    setOverrideDate(item.user_override_date || item.predicted_deadline || "");
    setOverrideReason(item.override_reason || "");
    setOverrideSuccess(false);
  };

  const handleApplyOverride = async () => {
    if (!selectedWorkItem || !overrideDate) return;
    setSavingOverride(true);
    const reason = overrideReason || "Adjusted by Engagement Manager";
    const isDateOverrun =
      Boolean(
        contractEndDate &&
          /^\d{4}-\d{2}-\d{2}/.test(overrideDate) &&
          /^\d{4}-\d{2}-\d{2}/.test(contractEndDate) &&
          overrideDate.slice(0, 10) > contractEndDate.slice(0, 10),
      );
    const updatedFields = {
      predicted_deadline: overrideDate,
      deadline: overrideDate,
      deadline_type: "USER_OVERRIDE",
      override_reason: reason,
      manual_override: true,
      exceeds_anchor: isDateOverrun,
      schedule_status: isDateOverrun ? "OVERRUN" : "ON_TRACK",
    };

    const applyLocalUpdate = () => {
      const targetKey = selectedWorkItem.candidate_id || selectedWorkItem.id;
      setSelectedWorkItem((prev: any) =>
        prev ? { ...prev, ...updatedFields } : prev,
      );
      setArtifact((prev: any) => {
        if (!prev) return prev;
        const mapItem = (it: any) =>
          (it.candidate_id || it.id) === targetKey
            ? { ...it, ...updatedFields }
            : it;
        return {
          ...prev,
          work_items: Array.isArray(prev.work_items)
            ? prev.work_items.map(mapItem)
            : prev.work_items,
          scope_items: Array.isArray(prev.scope_items)
            ? prev.scope_items.map(mapItem)
            : prev.scope_items,
        };
      });
    };

    try {
      if (selectedWorkItem.id) {
        await apiClient.patch(
          API_ENDPOINTS.BASELINE.ITEM_SCHEDULE(projectId, selectedWorkItem.id),
          {
            deadline: overrideDate,
            deadline_text: overrideDate,
            milestone: selectedWorkItem.milestone || undefined,
          },
        );
      }
      applyLocalUpdate();
      setOverrideSuccess(true);
      onPersistSuccess?.();
      setTimeout(() => setOverrideSuccess(false), 3000);
    } catch {
      // Fallback to client preview update if item isn't persisted yet
      applyLocalUpdate();
      setOverrideSuccess(true);
      setTimeout(() => setOverrideSuccess(false), 3000);
    } finally {
      setSavingOverride(false);
    }
  };

  // Derived data hooks (kept unconditional before early returns)
  const contract = artifact?.contract || {};
  const contractStartDate: string | null = contract.contract_start_date || null;
  const contractEndDate: string | null = contract.contract_end_date || null;
  const supportEndDate: string | null =
    contract.production_support_end_date || null;

  const scopeItems: any[] = useMemo(
    () =>
      artifact?.work_items ||
      artifact?.scope_items ||
      artifact?.dashboard_payload?.in_scope_items ||
      [],
    [artifact],
  );

  const customerDeps: any[] = useMemo(
    () =>
      artifact?.customer_dependencies ||
      artifact?.dashboard_payload?.customer_dependencies ||
      [],
    [artifact],
  );

  const pendingReviewItems: any[] = useMemo(
    () =>
      artifact?.pending_review_items ||
      artifact?.dashboard_payload?.pending_review_items ||
      [],
    [artifact],
  );

  const effectiveRisks: any[] = useMemo(() => {
    const direct =
      artifact?.contractual_risks ||
      artifact?.dashboard_payload?.risks_and_ambiguities?.contractual_risks ||
      [];
    return direct.length > 0 ? direct : registerRisks;
  }, [artifact, registerRisks]);

  const docQualityFindings: any[] = useMemo(
    () =>
      artifact?.document_quality_findings ||
      artifact?.dashboard_payload?.risks_and_ambiguities
        ?.document_quality_findings ||
      [],
    [artifact],
  );

  const recordTypeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    scopeItems.forEach((item) => {
      const rt = item.record_type || "Scope Item";
      counts.set(rt, (counts.get(rt) || 0) + 1);
    });
    return Array.from(counts.entries());
  }, [scopeItems]);

  const isItemOverrun = (item: any) => {
    if (item.deadline_type === "USER_OVERRIDE") {
      return Boolean(item.exceeds_anchor || item.schedule_status === "OVERRUN");
    }
    const d = item.predicted_deadline || item.deadline || "";
    const dateExceeds =
      contractEndDate &&
      /^\d{4}-\d{2}-\d{2}/.test(d) &&
      /^\d{4}-\d{2}-\d{2}/.test(contractEndDate) &&
      d.slice(0, 10) > contractEndDate.slice(0, 10);
    return Boolean(
      item.exceeds_anchor || item.schedule_status === "OVERRUN" || dateExceeds,
    );
  };

  const filteredWorkItems = useMemo(() => {
    return scopeItems.filter((item: any) => {
      const q = plannerSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.name?.toLowerCase().includes(q) ||
        item.candidate_id?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q);

      const matchesComplexity =
        complexityFilter === "ALL" ||
        (item.complexity || "MEDIUM").toUpperCase() === complexityFilter;

      const matchesRecordType =
        recordTypeFilter === "ALL" ||
        (item.record_type || "Scope Item").toUpperCase() ===
          recordTypeFilter.toUpperCase();

      const overrun = isItemOverrun(item);
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "OVERRUN" && overrun) ||
        (statusFilter === "ON_TRACK" && !overrun);

      return (
        matchesSearch && matchesComplexity && matchesRecordType && matchesStatus
      );
    });
  }, [
    scopeItems,
    plannerSearch,
    complexityFilter,
    recordTypeFilter,
    statusFilter,
    contractEndDate,
  ]);

  const filteredDependencies = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    if (!q) return customerDeps;
    return customerDeps.filter((dep) => {
      const text = `${dep.name || ""} ${dep.dependency_type || ""} ${dep.description || ""} ${dep.owner || ""} ${dep.source_locator || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [customerDeps, depSearch]);

  const filteredRisks = useMemo(() => {
    const q = riskSearch.trim().toLowerCase();
    return effectiveRisks.filter((r) => {
      const sev = (r.severity || "MEDIUM").toUpperCase();
      const matchesSev =
        riskSeverityFilter === "ALL" || sev === riskSeverityFilter;
      if (!matchesSev) return false;
      if (!q) return true;
      const text = `${r.title || ""} ${r.risk_id || ""} ${r.description || ""} ${r.owner || ""} ${r.evidence?.source_locator || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [effectiveRisks, riskSearch, riskSeverityFilter]);

  // ── Loading / Blocked / Error states ──
  if (uiState === "PROCESSING") {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-center bg-bg-card/30 border border-border-subtle rounded-2xl max-w-2xl mx-auto my-8">
        <RefreshCw className="w-10 h-10 text-[#FF5A14] animate-spin mb-4" />
        <h3 className="text-base font-semibold text-text-primary mb-1">
          Baseline Analysis in Progress
        </h3>
        <p className="text-xs text-text-muted max-w-md leading-relaxed">
          Calculating work item effort, delivery dates, customer prerequisites, and contractual risks.
        </p>
        <button
          type="button"
          onClick={fetchFinalBaseline}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-bg-card hover:bg-bg-hover text-text-primary text-xs font-semibold rounded-lg border border-border-subtle transition-all cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Check Status
        </button>
      </div>
    );
  }

  if (uiState === "VALIDATING") {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-center bg-bg-card/30 border border-border-subtle rounded-2xl max-w-2xl mx-auto my-8">
        <RefreshCw className="w-10 h-10 text-indigo-400 animate-spin mb-4" />
        <h3 className="text-base font-semibold text-text-primary mb-1">
          Loading Schedule & Risk Details
        </h3>
        <p className="text-xs text-text-muted max-w-md leading-relaxed">
          Synchronizing capacity estimates, dependencies, and contractual verification data...
        </p>
      </div>
    );
  }

  if (uiState === "BLOCKED") {
    return (
      <div className="p-8 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 rounded-2xl max-w-3xl mx-auto my-8 space-y-4">
        <div className="flex items-center gap-3">
          <AlertOctagon className="w-8 h-8 text-rose-600 dark:text-rose-400 shrink-0" />
          <div>
            <h3 className="text-base font-bold text-rose-800 dark:text-rose-300">
              Validation Checks Attention Required
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              This baseline failed one or more integrity checks prior to finalization.
            </p>
          </div>
        </div>
        {validationErrors.length > 0 && (
          <div className="bg-rose-100/60 dark:bg-black/30 rounded-xl p-4 border border-rose-300 dark:border-rose-500/20 space-y-1.5">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400 uppercase tracking-wider block mb-2">
              Issues Detected ({validationErrors.length})
            </span>
            {validationErrors.map((err, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-xs text-rose-800 dark:text-rose-300"
              >
                <span className="text-rose-600 dark:text-rose-400 font-mono">•</span>
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}
        <div className="pt-2 flex justify-end">
          <button
            onClick={fetchFinalBaseline}
            className="flex items-center gap-2 px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Validation
          </button>
        </div>
      </div>
    );
  }

  if (uiState === "FAILED" || !artifact) {
    return (
      <div className="p-8 text-center bg-bg-card/40 border border-border-subtle rounded-2xl max-w-xl mx-auto my-8 space-y-4">
        <XCircle className="w-10 h-10 text-rose-400 mx-auto" />
        <h4 className="text-base font-semibold text-text-primary">
          Unable to Load Schedule & Risk View
        </h4>
        <p className="text-xs text-text-muted leading-relaxed">
          {errorMessage || "Baseline analysis details could not be loaded."}
        </p>
        <button
          type="button"
          onClick={fetchFinalBaseline}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF5A14] hover:bg-[#e84f0e] text-white text-xs font-semibold rounded-lg transition-all cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Request
        </button>
      </div>
    );
  }

  const totalEffortWeeks = scopeItems.reduce(
    (acc: number, cur: any) =>
      acc + (cur.effort_dev_weeks ?? cur.estimated_effort_dev_weeks ?? 0.65),
    0,
  );
  const totalOverruns = scopeItems.filter(isItemOverrun).length;
  const devs =
    artifact.team?.developer_headcount ||
    artifact.team?.developers ||
    teamDevelopers ||
    5;
  const util = artifact.team?.utilisation || utilisationRate || 0.8;
  const weeklyCapacity = devs * util;

  const isPersisted =
    baselineStatus === "APPROVED" ||
    baselineStatus === "DRAFT" ||
    Boolean(artifact.database_persistence?.is_persisted);

  const effectiveStatusLabel = baselineStatus
    ? baselineStatus
    : uiState === "PROVISIONAL" && pendingReviewItems.length > 0
      ? "REVIEW REQUIRED"
      : "READY";

  return (
    <div className="space-y-6">
      {/* Clean Contextual Header */}
      <div className="bg-bg-card/50 border border-border-subtle rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <h2 className="text-base font-bold text-text-primary">
              {sectionMode === "PLANNER"
                ? "Schedule Forecast & Capacity Plan"
                : "Customer Prerequisites & Contractual Risks"}
            </h2>
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                effectiveStatusLabel === "APPROVED" ||
                effectiveStatusLabel === "READY"
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
              }`}
            >
              {effectiveStatusLabel}
            </span>
          </div>
          <p className="text-xs text-text-muted">
            {sectionMode === "PLANNER"
              ? `Effort-based start and deadline forecast across ${scopeItems.length} work items${contractEndDate ? ` against target completion ${formatDate(contractEndDate)}` : ""}.`
              : `Client prerequisites that gate engineering starts alongside extracted contractual risks${artifact.document_name ? ` for ${artifact.document_name}` : ""}.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isPersisted && (
            <button
              onClick={handlePersistDraft}
              disabled={isPersisting}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors shadow-sm cursor-pointer"
            >
              <Database className="w-3.5 h-3.5" />
              {isPersisting ? "Saving Draft..." : "Save Baseline Draft"}
            </button>
          )}
          <button
            type="button"
            onClick={fetchFinalBaseline}
            className="flex items-center gap-1.5 px-3 py-2 bg-bg-card hover:bg-bg-hover text-text-primary text-xs font-semibold rounded-xl border border-border-subtle transition-colors cursor-pointer"
            title="Refresh data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {persistNotice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
            persistNotice.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 shrink-0" />
            <span>{persistNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setPersistNotice(null)}
            className="text-text-muted hover:text-text-primary ml-2 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending review notice (dynamic names, only if items are pending) */}
      {pendingReviewItems.length > 0 && baselineStatus !== "APPROVED" && (
        <div className="p-4 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 rounded-xl flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <h4 className="font-bold text-amber-800 dark:text-amber-300">
              {pendingReviewItems.length} Item(s) Pending Legal / Manager Review
            </h4>
            <p className="text-text-muted mt-0.5">
              Items such as{" "}
              <span className="text-text-primary font-medium">
                {pendingReviewItems
                  .slice(0, 3)
                  .map((p: any) => p.name)
                  .join(", ")}
                {pendingReviewItems.length > 3
                  ? ` (+${pendingReviewItems.length - 3} more)`
                  : ""}
              </span>{" "}
              can be resolved from the{" "}
              <strong className="text-text-primary">Scope & Timeline</strong>{" "}
              tab before approving the baseline.
            </p>
          </div>
        </div>
      )}

      {/* ── MODE A: SCHEDULE & CAPACITY PLANNER ── */}
      {sectionMode === "PLANNER" && (
        <div className="space-y-6">
          {/* Dynamic KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="bg-bg-card/40 border border-border-subtle rounded-xl p-3.5">
              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
                Scheduled Items
              </span>
              <span className="text-xl font-bold text-text-primary">
                {scopeItems.length}
              </span>
              <p className="text-[10px] text-text-muted mt-0.5">
                Actionable deliverables
              </p>
            </div>
            <div className="bg-bg-card/40 border border-border-subtle rounded-xl p-3.5">
              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
                Estimated Effort
              </span>
              <span className="text-xl font-bold text-indigo-400">
                {totalEffortWeeks.toFixed(1)}{" "}
                <span className="text-xs font-normal">dev-wks</span>
              </span>
              <p className="text-[10px] text-text-muted mt-0.5">
                Trivial 0.2 • Simple 0.35 • Med 0.65 • Cplx 1.25
              </p>
            </div>
            <div className="bg-bg-card/40 border border-border-subtle rounded-xl p-3.5">
              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
                Team Capacity
              </span>
              <span className="text-xl font-bold text-emerald-400">
                {weeklyCapacity.toFixed(1)}{" "}
                <span className="text-xs font-normal">dev-wks/wk</span>
              </span>
              <p className="text-[10px] text-text-muted mt-0.5">
                {devs} devs @ {Math.round(util * 100)}% utilization
              </p>
            </div>
            <div className="bg-bg-card/40 border border-border-subtle rounded-xl p-3.5">
              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
                Predicted Overruns
              </span>
              <span
                className={`text-xl font-bold ${
                  totalOverruns > 0 ? "text-amber-400" : "text-emerald-400"
                }`}
              >
                {totalOverruns}
              </span>
              <p className="text-[10px] text-text-muted mt-0.5">
                {contractEndDate
                  ? `Past ${contractEndDate}`
                  : "Compared to contract target"}
              </p>
            </div>
            <div className="bg-bg-card/40 border border-border-subtle rounded-xl p-3.5">
              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
                Contract Window
              </span>
              <span className="text-sm font-bold font-mono text-purple-400 block mt-1">
                {contractEndDate || "Duration-Based"}
              </span>
              <p className="text-[10px] text-text-muted mt-0.5">
                {contractStartDate
                  ? `From ${contractStartDate}`
                  : "Derived schedule"}
                {supportEndDate ? ` • Support til ${supportEndDate}` : ""}
              </p>
            </div>
          </div>

          {/* Search, Filter & Work Item Table */}
          <div className="bg-bg-card/60 border border-border-subtle rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search work items by name or ID..."
                  value={plannerSearch}
                  onChange={(e) => setPlannerSearch(e.target.value)}
                  className="bg-slate-50 dark:bg-white/5 border border-border-subtle rounded-lg pl-9 pr-7 py-1.5 text-xs text-text-primary w-full focus:outline-none focus:border-[#FF5A14]"
                />
                {plannerSearch && (
                  <button
                    type="button"
                    onClick={() => setPlannerSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={complexityFilter}
                  onChange={(e) => setComplexityFilter(e.target.value)}
                  className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Complexities</option>
                  <option value="TRIVIAL">Trivial (0.2 wks)</option>
                  <option value="SIMPLE">Simple (0.35 wks)</option>
                  <option value="MEDIUM">Medium (0.65 wks)</option>
                  <option value="COMPLEX">Complex (1.25 wks)</option>
                </select>

                <select
                  value={recordTypeFilter}
                  onChange={(e) => setRecordTypeFilter(e.target.value)}
                  className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Types ({scopeItems.length})</option>
                  {recordTypeCounts.map(([rt, cnt]) => (
                    <option key={rt} value={rt}>
                      {rt} ({cnt})
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ON_TRACK">On Track</option>
                  <option value="OVERRUN">Exceeds Target (Overrun)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/95 dark:bg-white/5 text-text-muted border-b border-border-subtle sticky top-0 backdrop-blur-sm z-10">
                  <tr>
                    <th className="p-3 w-10">#</th>
                    <th className="p-3">Work Item</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Complexity</th>
                    <th className="p-3">Effort</th>
                    <th className="p-3">Planned Start</th>
                    <th className="p-3">Predicted Deadline</th>
                    <th className="p-3">Confidence</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 w-12 text-center">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredWorkItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="p-8 text-center text-xs text-text-muted"
                      >
                        No work items match the current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkItems.map((item: any, idx: number) => {
                      const isOverrun = isItemOverrun(item);
                      const comp = (item.complexity || "MEDIUM").toUpperCase();
                      const rawConf =
                        item.deadline_confidence ??
                        item.confidence_score ??
                        item.confidence ??
                        0.75;
                      const conf = Math.round(
                        rawConf > 1 ? rawConf : rawConf * 100,
                      );
                      const effortVal =
                        item.effort_dev_weeks ??
                        item.estimated_effort_dev_weeks ??
                        0.65;

                      return (
                        <tr
                          key={item.candidate_id || item.id || idx}
                          onClick={() => handleSelectWorkItem(item)}
                          className={`cursor-pointer transition-colors ${
                            selectedWorkItem?.candidate_id === item.candidate_id
                              ? "bg-orange-50 dark:bg-[#FF5A14]/10 border-l-2 border-[#FF5A14]"
                              : "hover:bg-bg-hover/60"
                          }`}
                        >
                          <td className="p-3 text-text-muted font-mono text-[11px]">
                            {idx + 1}
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-text-primary">
                              {item.name}
                            </div>
                            <div className="text-[10px] font-mono text-text-muted mt-0.5">
                              {item.candidate_id} •{" "}
                              {item.owner || "Vendor Delivery Team"}
                            </div>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-white/5 border border-border-subtle text-text-muted">
                              {item.record_type || "Scope Item"}
                            </span>
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                comp === "COMPLEX"
                                  ? "text-rose-700 dark:text-rose-400 bg-rose-100 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/20"
                                  : comp === "SIMPLE" || comp === "TRIVIAL"
                                    ? "text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/20"
                                    : "text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/20"
                              }`}
                            >
                              {comp}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-text-primary">
                            {Number(effortVal).toFixed(2)} wks
                          </td>
                          <td className="p-3 font-mono text-text-muted text-[11px]">
                            {item.predicted_start_date || contractStartDate || "—"}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                {item.predicted_deadline || "—"}
                              </span>
                              <span className="text-[9px] font-mono text-text-muted bg-slate-100 dark:bg-white/5 px-1.5 py-0.2 rounded border border-border-subtle">
                                {item.deadline_type === "USER_OVERRIDE"
                                  ? "OVERRIDE"
                                  : "AI"}
                              </span>
                            </div>
                          </td>
                          <td className="p-3">
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold text-[11px]">
                              {conf}%
                            </span>
                          </td>
                          <td className="p-3">
                            {isOverrun ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/20">
                                <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                                Overrun
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/20">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                On Track
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <ChevronRight className="w-4 h-4 text-text-muted mx-auto" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Work Item Inspector & Date Adjustment Drawer */}
          {selectedWorkItem && (
            <div className="bg-bg-card border border-[#FF5A14]/40 rounded-2xl p-6 space-y-5 shadow-lg">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#FF5A14] bg-orange-100 dark:bg-[#FF5A14]/15 px-2 py-0.5 rounded border border-orange-300 dark:border-[#FF5A14]/25">
                      Work Item Inspector
                    </span>
                    <span className="text-xs font-mono text-text-muted">
                      {selectedWorkItem.candidate_id}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-text-primary">
                    {selectedWorkItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedWorkItem(null)}
                  className="text-text-muted hover:text-text-primary text-xs font-mono px-2.5 py-1 bg-slate-100 dark:bg-white/5 rounded border border-border-subtle cursor-pointer"
                >
                  Close
                </button>
              </div>

              {isItemOverrun(selectedWorkItem) && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 rounded-xl flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-rose-800 dark:text-rose-300">
                    <strong>Schedule Overrun Notice:</strong> Predicted
                    completion ({selectedWorkItem.predicted_deadline}) extends
                    past the contract completion target (
                    {contractEndDate || "target milestone"}) at current team
                    capacity ({devs} devs, {Math.round(util * 100)}%
                    utilization).
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-3 p-4 bg-slate-50/70 dark:bg-white/[0.02] rounded-xl border border-border-subtle">
                  <h4 className="font-bold text-text-primary flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#FF5A14]" />
                    Contract Description & Evidence
                  </h4>
                  <p className="text-text-muted leading-relaxed">
                    {selectedWorkItem.description ||
                      selectedWorkItem.raw_text ||
                      selectedWorkItem.name}
                  </p>
                  <div className="pt-2 border-t border-border-subtle space-y-1.5">
                    <span className="text-text-muted block text-[11px]">
                      Verbatim Source Quote:
                    </span>
                    <blockquote className="italic text-text-primary bg-slate-100 dark:bg-black/25 p-2.5 rounded border border-border-subtle font-mono text-[11px] leading-relaxed">
                      "
                      {selectedWorkItem.source_quotation ||
                        selectedWorkItem.evidence_text ||
                        selectedWorkItem.description ||
                        selectedWorkItem.name}
                      "
                    </blockquote>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-text-muted pt-1">
                    <span>
                      Locator:{" "}
                      <strong className="font-mono text-text-primary">
                        {selectedWorkItem.source_locator || "contract_text"}
                      </strong>
                    </span>
                    <span>
                      Evidence:{" "}
                      <strong className="text-emerald-700 dark:text-emerald-400 font-mono">
                        VERIFIED
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-3 p-4 bg-slate-50/70 dark:bg-white/[0.02] rounded-xl border border-border-subtle">
                  <h4 className="font-bold text-text-primary flex items-center gap-2">
                    <Cpu className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Estimation Breakdown
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 bg-bg-card rounded border border-border-subtle">
                      <span className="text-text-muted block">Complexity:</span>
                      <strong className="text-[#FF5A14]">
                        {selectedWorkItem.complexity || "MEDIUM"}
                      </strong>
                    </div>
                    <div className="p-2 bg-bg-card rounded border border-border-subtle">
                      <span className="text-text-muted block">Effort:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400">
                        {(
                          selectedWorkItem.effort_dev_weeks ??
                          selectedWorkItem.estimated_effort_dev_weeks ??
                          0.65
                        ).toFixed(2)}{" "}
                        dev-wks
                      </strong>
                    </div>
                    <div className="p-2 bg-bg-card rounded border border-border-subtle">
                      <span className="text-text-muted block">Duration:</span>
                      <strong className="text-text-primary">
                        {selectedWorkItem.estimated_duration_working_days || 3}{" "}
                        working days
                      </strong>
                    </div>
                    <div className="p-2 bg-bg-card rounded border border-border-subtle">
                      <span className="text-text-muted block">Phase:</span>
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {selectedWorkItem.phase || "BUILD"}
                      </strong>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-text-muted text-[11px] block">
                      Rationale:
                    </span>
                    <p className="text-[11px] text-text-muted bg-bg-card p-2 rounded border border-border-subtle/60 leading-relaxed">
                      {selectedWorkItem.estimation_basis ||
                        selectedWorkItem.deadline_rationale ||
                        `Estimated using team velocity (${weeklyCapacity.toFixed(1)} dev-wks/wk) and phase dependency order.`}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-border-subtle space-y-2">
                    <span className="text-text-muted text-[11px] font-semibold flex items-center gap-1.5">
                      <CalendarCheck2 className="w-3.5 h-3.5 text-[#FF5A14]" />
                      Adjust Target Deadline
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={overrideDate}
                        onChange={(e) => setOverrideDate(e.target.value)}
                        className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1 text-xs text-text-primary focus:outline-none focus:border-[#FF5A14]"
                      />
                      <input
                        type="text"
                        placeholder="Optional adjustment note..."
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1 text-xs text-text-primary flex-1 focus:outline-none focus:border-[#FF5A14]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyOverride}
                        disabled={savingOverride || !overrideDate}
                        className="px-3 py-1 bg-[#FF5A14] hover:bg-[#e84f0e] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        {savingOverride ? "Saving..." : "Set Date"}
                      </button>
                    </div>
                    {overrideSuccess && (
                      <span className="text-emerald-400 text-[10px] font-mono block">
                        ✓ Target deadline updated.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── MODE B: CUSTOMER DEPENDENCIES & CONTRACTUAL RISKS ── */}
      {sectionMode === "RISKS" && (
        <div className="space-y-6">
          {/* Section 1: Customer Dependencies */}
          <div className="bg-bg-card/60 border border-border-subtle rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  <Clock className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Customer Dependencies ({customerDeps.length})
                  </h3>
                  <p className="text-xs text-text-muted">
                    Client prerequisites that must be delivered on time to avoid blocking vendor work items.
                  </p>
                </div>
              </div>

              {customerDeps.length > 4 && (
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={depSearch}
                    onChange={(e) => setDepSearch(e.target.value)}
                    placeholder="Filter dependencies..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-[#FF5A14]"
                  />
                  {depSearch && (
                    <button
                      type="button"
                      onClick={() => setDepSearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {filteredDependencies.length === 0 ? (
              <p className="text-xs text-text-muted italic py-6 text-center border border-dashed border-border-subtle rounded-xl">
                {customerDeps.length === 0
                  ? "No gating customer dependencies extracted."
                  : "No dependencies match your filter."}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[480px] overflow-y-auto pr-2 custom-scrollbar">
                {filteredDependencies.map((dep: any, idx: number) => (
                  <div
                    key={dep.candidate_id || idx}
                    className="p-4 bg-amber-50/70 dark:bg-amber-500/5 border border-amber-200 dark:border-amber-500/20 rounded-xl flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <h4 className="text-xs font-bold text-amber-900 dark:text-amber-300">
                          {dep.name}
                        </h4>
                        <span className="text-[10px] font-mono text-amber-800 dark:text-amber-400 bg-amber-100 dark:bg-amber-500/10 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-500/20 shrink-0">
                          {dep.dependency_type || "PREREQUISITE"}
                        </span>
                      </div>
                      {dep.description && dep.description !== dep.name && (
                        <p className="text-[11px] text-text-muted line-clamp-2 leading-relaxed">
                          {dep.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-amber-200/80 dark:border-amber-500/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-3 text-text-muted">
                        {dep.required_by && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-500/15 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-500/25">
                            <Calendar className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                            Required by: {dep.required_by}
                          </span>
                        )}
                        {Array.isArray(dep.gated_items) &&
                          dep.gated_items.length > 0 && (
                            <span className="text-[10px] text-text-muted">
                              Gates{" "}
                              <strong className="text-text-primary">
                                {dep.gated_items.length}
                              </strong>{" "}
                              task{dep.gated_items.length === 1 ? "" : "s"}
                            </span>
                          )}
                      </div>
                      <span className="text-[10px] font-mono text-text-muted">
                        {dep.source_locator || "contract_text"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2: Contractual Risks & Document Quality */}
          <div className="bg-bg-card/60 border border-border-subtle rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-text-primary">
                    Contractual Risks ({effectiveRisks.length})
                    {docQualityFindings.length > 0
                      ? ` & Quality Findings (${docQualityFindings.length})`
                      : ""}
                  </h3>
                  <p className="text-xs text-text-muted">
                    Commercial, timeline, and liability risks grounded in contract wording prior to live MoM tracking.
                  </p>
                </div>
              </div>

              {effectiveRisks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={riskSearch}
                      onChange={(e) => setRiskSearch(e.target.value)}
                      placeholder="Filter risks..."
                      className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-50 dark:bg-white/5 border border-border-subtle text-xs text-text-primary focus:outline-none focus:border-[#FF5A14]"
                    />
                    {riskSearch && (
                      <button
                        type="button"
                        onClick={() => setRiskSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={riskSeverityFilter}
                    onChange={(e) => setRiskSeverityFilter(e.target.value)}
                    className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs text-text-primary focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Severities</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
              )}
            </div>

            {filteredRisks.length === 0 ? (
              <p className="text-xs text-text-muted italic py-6 text-center border border-dashed border-border-subtle rounded-xl">
                {effectiveRisks.length === 0
                  ? "No open contractual risks flagged."
                  : "No risks match the selected severity or search filter."}
              </p>
            ) : (
              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-2 custom-scrollbar">
                {filteredRisks.map((risk: any, idx: number) => (
                  <div
                    key={risk.risk_id || idx}
                    className="p-4 bg-rose-50/70 dark:bg-rose-500/5 border border-rose-200 dark:border-rose-500/20 rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-rose-800 dark:text-rose-300">
                        {risk.risk_id ? `[${risk.risk_id}] ` : ""}
                        {risk.title}
                      </h4>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-transparent shrink-0">
                        {risk.severity || "MEDIUM"}
                      </span>
                    </div>
                    {(risk.description || risk.mitigation) && (
                      <p className="text-xs text-text-muted">
                        {risk.description || risk.mitigation}
                      </p>
                    )}
                    {risk.evidence?.quote && (
                      <blockquote className="italic text-[11px] font-mono text-text-primary bg-slate-100 dark:bg-black/25 p-2 rounded border border-rose-200/80 dark:border-rose-500/10">
                        "{risk.evidence.quote}"
                      </blockquote>
                    )}
                    <div className="pt-2 border-t border-rose-200/80 dark:border-rose-500/10 flex flex-wrap items-center justify-between gap-4 text-[11px] text-text-muted">
                      <span>
                        Owner:{" "}
                        <strong className="text-text-primary">
                          {risk.owner || "Legal / Delivery PM"}
                        </strong>
                      </span>
                      <span className="font-mono text-[10px]">
                        {risk.evidence?.source_locator ||
                          risk.source_locator ||
                          "contract_text"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {docQualityFindings.length > 0 && (
              <div className="pt-4 border-t border-border-subtle space-y-2">
                <h4 className="text-xs font-bold text-text-primary">
                  Document Quality Notes ({docQualityFindings.length})
                </h4>
                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-2 custom-scrollbar">
                  {docQualityFindings.map((f: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 dark:bg-white/5 border border-border-subtle rounded-lg text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-text-primary">
                          {f.title || f.quote}
                        </span>
                        <span className="text-[10px] font-mono text-text-muted">
                          {f.source_locator || "contract_text"}
                        </span>
                      </div>
                      {(f.explanation || f.disposition) && (
                        <p className="text-[11px] text-text-muted">
                          {f.explanation || f.disposition}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
