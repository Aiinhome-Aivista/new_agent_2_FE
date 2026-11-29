import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import apiClient from "../api/apiClient";
import { API_ENDPOINTS } from "../api/endpoints";
import { Loader } from "../components/Loader";
import { useDocumentProgress } from "../context/DocumentProgressContext";
import { useToast } from "../hooks";
import { formatDate, formatDateTime } from "../utils";
import { BASELINE_STEPS as baselineSteps, mapStageToBaselineStepIndex } from "../constants/pipelineSteps";
import {
  Loader2,
  Info,
  Download,
  CheckCheck,
  Circle,
  AlertCircle,
  X,
  AlertTriangle,
  ChevronRight,
  ShieldAlert,
  Briefcase,
  Sparkles,
  Clock,
  FileText,
  User,
  Activity,
  TrendingUp,
  RotateCcw,
  CheckCircle2,
  History,
  ScrollText,
  Tag,
  Hash,
  ListOrdered,
  Square,
  UploadCloud,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { RiskLifecycleView } from "../components/tracker/RiskLifecycleView";

interface TrackerStep {
  key: string;
  name: string;
  desc: string;
  metricKey?: string;
}

const steps: TrackerStep[] = [
  {
    key: "Document Ingestion",
    name: "Document Ingestion",
    desc: "Reading and parsing project status report / MoM updates.",
  },
  {
    key: "Scope & Deliverables Verification",
    name: "Scope & Deliverables Verification",
    desc: "Verifying active commitments and progress against project baseline.",
    metricKey: "matched_activities",
  },
  {
    key: "Dependency & Blocker Analysis",
    name: "Dependency & Blocker Analysis",
    desc: "Identifying execution prerequisites, blockers, and dependencies.",
  },
  {
    key: "Risk & Timeline Evaluation",
    name: "Risk & Timeline Evaluation",
    desc: "Evaluating critical path impact, risk scores, and timeline variances.",
    metricKey: "delayed_deliverables",
  },
  {
    key: "Finalizing Insights",
    name: "Finalizing Executive Insights",
    desc: "Generating executive summary, recommendations, and updating risk tracker.",
  },
];

export const mapStageToRiskStepIndex = (stage: string, progress?: number): number => {
  if (!stage) return 0;
  const s = stage.toLowerCase();
  if (
    s.includes("saving") ||
    s.includes("finaliz") ||
    s.includes("complete") ||
    s.includes("history")
  ) {
    return 4;
  }
  if (
    s.includes("calculating risk") ||
    s.includes("risk score") ||
    s.includes("timeline") ||
    s.includes("scoring") ||
    s.includes("summary") ||
    s.includes("generating ai summary")
  ) {
    return 3;
  }
  if (
    s.includes("prerequisite") ||
    s.includes("dependenc") ||
    s.includes("blocker") ||
    s.includes("execution priorit") ||
    s.includes("priority")
  ) {
    return 2;
  }
  if (
    s.includes("in-scope") ||
    s.includes("out-of-scope") ||
    s.includes("deliverable") ||
    s.includes("verif") ||
    s.includes("scope") ||
    s.includes("activity") ||
    s.includes("activities")
  ) {
    return 1;
  }

  // Safety progress fallbacks
  if (progress !== undefined && progress >= 85) return 4;
  if (progress !== undefined && progress >= 70) return 3;
  if (progress !== undefined && progress >= 50) return 2;
  if (progress !== undefined && progress >= 25) return 1;

  return 0;
};

const categoryLabels: Record<string, string> = {
  SCOPE_CREEP: "Scope Creep",
  SCOPE_CHANGE: "Scope Change",
  DELAY: "Delay Risk",
  MISSING_DELIVERABLE: "Missing Deliverable",
  DEPENDENCY: "Dependency Risk",
  WAITING_DEPENDENCY: "Waiting Dependency",
  STAKEHOLDER: "Stakeholder Risk",
  ROOT_CAUSE: "Root Cause Blocker",
  ROOT_CAUSE_BLOCKER: "Root Cause Blocker",
  EXECUTION_BLOCKER: "Execution Blocker",
  CRITICAL_PATH_RISK: "Cascade Impact",
  SCHEDULE_RISK: "Schedule Risk",
  CUSTOMER_DEPENDENCY: "Customer Dependency",
  INTERNAL_DEPENDENCY: "Internal Dependency",
  TECHNICAL_DEPENDENCY: "Technical Dependency",
  ISSUE: "Issue",
  ACTION_ITEM: "Action Item",
  CHANGE_REQUEST: "Change Request",
  IN_PROGRESS_RISK: "Execution Risk",
  GENERAL: "Execution Risk",
};

const typeLabels: Record<string, string> = {
  ACTIVITY: "Activity",
  NEW_REQUEST: "New Request",
  CHANGE_REQUEST: "Change Request",
  DEPENDENCY: "Dependency",
  BLOCKER: "Blocker",
  ACTION_ITEM: "Action Item",
  DECISION: "Decision",
  RISK_MENTIONED: "Risk Mentioned",
};

const riskLevelConfig: Record<
  string,
  { bg: string; text: string; border: string; glow: string; dot: string }
> = {
  LOW: {
    bg: "bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-400",
    border: "border-emerald-500/20",
    glow: "shadow-emerald-500/10",
    dot: "bg-emerald-500 dark:bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.5)]",
  },
  MEDIUM: {
    bg: "bg-yellow-500/10",
    text: "text-amber-700 dark:text-yellow-400",
    border: "border-yellow-500/20",
    glow: "shadow-yellow-500/10",
    dot: "bg-amber-500 dark:bg-yellow-400 shadow-[0_0_6px_rgba(234,179,8,0.5)]",
  },
  HIGH: {
    bg: "bg-orange-500/10",
    text: "text-orange-700 dark:text-orange-400",
    border: "border-orange-500/20",
    glow: "shadow-orange-500/10",
    dot: "bg-orange-500 dark:bg-orange-400 shadow-[0_0_6px_rgba(249,115,22,0.5)]",
  },
  CRITICAL: {
    bg: "bg-rose-500/10",
    text: "text-rose-700 dark:text-rose-400",
    border: "border-rose-500/20",
    glow: "shadow-rose-500/10",
    dot: "bg-red-500 dark:bg-red-400 shadow-[0_0_6px_rgba(239,68,68,0.6)] animate-pulse",
  },
};

// Format timestamp with full date and time
const formatTimestamp = (
  ts: string | null | undefined,
  opts?: { full?: boolean },
) => {
  if (!ts) return "—";
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  if (opts?.full) {
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export interface PendingSuggestion {
  reason?: string;
  evidence?: string;
  source?: string;
  document_id?: number;
}

interface ExtractedNarratives {
  _type?: string;
  executive_summary?: string;
  original_contract_sentence?: string;
  mom_evidence?: string;
  gap_analysis?: string;
  why_important?: string;
  business_impact?: {
    immediate?: string;
    future?: string;
  };
  ai_interpretation?: string;
  execution_chain?: (string | { name?: string; title?: string; activity?: string })[];
  owner?: string;
  pending_suggestion?: PendingSuggestion;
  updatesHistory?: Array<{
    phaseName: string;
    executive_summary?: string;
    mom_evidence?: string;
    gap_analysis?: string;
    ai_interpretation?: string;
    business_impact?: {
      immediate?: string;
      future?: string;
    };
    rawText?: string;
  }>;
}

export function extractPmoNarratives(reasoningInput: any): {
  narratives: ExtractedNarratives;
  legacyDescription: string;
} {
  let narratives: ExtractedNarratives = {};
  let legacyDescription = "";
  const collectedNarrativeObjects: any[] = [];
  const plainTextChunks: string[] = [];

  if (!reasoningInput) {
    return { narratives, legacyDescription };
  }

  // Recursive unwrap of stringified JSON
  const unwrapJson = (val: any, depth = 0): any => {
    if (depth > 5) return val;
    if (typeof val !== "string") return val;
    const trimmed = val.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        return unwrapJson(parsed, depth + 1);
      } catch {
        return val;
      }
    }
    return val;
  };

  const processObject = (obj: any) => {
    if (!obj || typeof obj !== "object") return;

    if (obj.pending_suggestion && typeof obj.pending_suggestion === "object") {
      narratives.pending_suggestion = obj.pending_suggestion;
    }

    const hasPmoFields =
      obj._type === "pmo_narrative" ||
      !!obj.executive_summary ||
      !!obj.gap_analysis ||
      !!obj.why_important ||
      !!obj.business_impact ||
      !!obj.mom_evidence ||
      !!obj.ai_interpretation;

    if (hasPmoFields) {
      collectedNarrativeObjects.push(obj);
      narratives = {
        ...narratives,
        ...obj,
        _type: "pmo_narrative",
        business_impact: {
          ...(narratives.business_impact || {}),
          ...(typeof obj.business_impact === "object" ? obj.business_impact : {}),
        },
      };
    }

    if (typeof obj.text === "string" && obj.text.trim()) {
      processText(obj.text);
    }
  };

  const processText = (textStr: string) => {
    if (!textStr || typeof textStr !== "string") return;

    // Split on update delimiters
    const chunks = textStr.split(/(?:\r?\n|^)Update:\s*/i);

    for (const chunk of chunks) {
      const trimmed = chunk.trim();
      if (!trimmed) continue;

      const unwrapped = unwrapJson(trimmed);
      if (typeof unwrapped === "object" && unwrapped !== null) {
        processObject(unwrapped);
      } else if (typeof unwrapped === "string") {
        const cleanStr = unwrapped.trim();
        if (cleanStr && !cleanStr.startsWith("{") && !cleanStr.startsWith("[")) {
          plainTextChunks.push(cleanStr);
        }
      }
    }
  };

  const initialParsed = unwrapJson(reasoningInput);
  if (typeof initialParsed === "object" && initialParsed !== null) {
    processObject(initialParsed);
  } else if (typeof initialParsed === "string") {
    processText(initialParsed);
  }

  // Build updatesHistory if multiple narrative snapshots exist
  if (collectedNarrativeObjects.length > 1) {
    narratives.updatesHistory = collectedNarrativeObjects.map((item, idx) => ({
      phaseName: idx === 0 ? "Initial Assessment" : `Update #${idx}`,
      executive_summary: item.executive_summary,
      mom_evidence: item.mom_evidence,
      gap_analysis: item.gap_analysis,
      ai_interpretation: item.ai_interpretation,
      business_impact: typeof item.business_impact === "object" ? item.business_impact : undefined,
    }));
  }

  // Check legacyDescription
  if (narratives._type === "pmo_narrative" || narratives.executive_summary) {
    legacyDescription = "";
  } else if (plainTextChunks.length > 0) {
    legacyDescription = Array.from(new Set(plainTextChunks)).join("\n\n");
  } else if (typeof reasoningInput === "string") {
    let cleaned = reasoningInput.trim();
    if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
      try {
        const obj = JSON.parse(cleaned);
        cleaned = obj.text || obj.summary || obj.description || obj.executive_summary || "";
      } catch {}
    }
    cleaned = cleaned.replace(/\\"/g, '"').replace(/^"|"$/g, "");
    if (!cleaned.startsWith("{")) {
      legacyDescription = cleaned;
    }
  }

  return { narratives, legacyDescription };
}

// Build audit trail entries from a risk item
const buildAuditTrail = (item: any) => {
  const entries: {
    id: string;
    action: string;
    actor: string;
    email?: string;
    timestamp: string | null;
    note?: string;
    type: "created" | "resolved" | "reactivated" | "updated" | "suggested" | "confirmed" | "dismissed";
    document?: string;
    documentId?: number;
  }[] = [];

  // Created entry
  entries.push({
    id: `${item.id}-created`,
    action: "Risk Identified",
    actor: item.created_by_name || "AI Engine",
    email: item.created_by_email,
    timestamp: item.created_at,
    note: `Risk detected from document analysis. Score: ${item.risk_score}/100.`,
    type: "created",
    document: item.document_name,
    documentId: item.source_document_id,
  });

  // Resolved entry
  if (item.status === "RESOLVED" && item.resolved_at) {
    entries.push({
      id: `${item.id}-resolved`,
      action: "Marked as Resolved",
      actor: item.resolved_by_name || "User",
      email: item.resolved_by_email,
      timestamp: item.resolved_at,
      note: item.resolution,
      type: "resolved",
    });
  }

  // Additional audit entries from audit_trail field if it exists
  if (item.audit_trail && Array.isArray(item.audit_trail)) {
    item.audit_trail.forEach((entry: any, idx: number) => {
      // Skip CREATED event from backend since we manually add a richer "Risk Identified" entry
      if (
        entry.action === "CREATED" ||
        entry.action === "CREATE_TRACKER_ITEM"
      ) {
        return;
      }

      let actionLabel = entry.action || "Updated";
      let type: "created" | "resolved" | "reactivated" | "updated" | "suggested" | "confirmed" | "dismissed" = "updated";
      let note = "";

      if (entry.action === "RESOLVE_TRACKER_ITEM") {
        actionLabel = "Marked as Resolved";
        type = "resolved";
        note = entry.details?.resolution || "";
      } else if (entry.action === "REACTIVATE_TRACKER_ITEM") {
        actionLabel = "Reactivated";
        type = "reactivated";
        note = entry.details?.reason || "";
      } else if (entry.action === "SUGGESTED_RESOLUTION") {
        actionLabel = "Resolution Suggested";
        type = "suggested";
        const d = typeof entry.details === "object" && entry.details ? entry.details : {};
        note = d.reason ? `${d.reason}${d.evidence ? ` (Evidence: "${d.evidence}")` : ""}` : "Resolution suggested by AI analysis";
      } else if (entry.action === "CONFIRMED_RESOLUTION") {
        actionLabel = "Resolution Confirmed by PM";
        type = "confirmed";
        const d = typeof entry.details === "object" && entry.details ? entry.details : {};
        note = d.confirmed_by ? `Confirmed by ${d.confirmed_by}` : "Resolution confirmed by PM";
      } else if (entry.action === "DISMISSED_SUGGESTION") {
        actionLabel = "Suggestion Dismissed";
        type = "dismissed";
        const d = typeof entry.details === "object" && entry.details ? entry.details : {};
        note = d.dismissed_by ? `Dismissed by ${d.dismissed_by}` : "Suggestion dismissed by PM";
      } else {
        note =
          typeof entry.details === "object"
            ? JSON.stringify(entry.details)
            : String(entry.details || "");
      }

      // Check if this is a duplicate of the current status resolution to avoid double entries
      if (
        type === "resolved" &&
        item.status === "RESOLVED" &&
        item.resolved_at === entry.created_at
      ) {
        // Skip adding from audit_trail if we already added it in the basic block, OR
        // we can just remove the basic block entirely and rely only on audit_trail.
        // Actually we will let it add, but we need to deduplicate.
      }

      entries.push({
        id: `${item.id}-trail-${idx}`,
        action: actionLabel,
        actor: entry.user_name || entry.agent_name || "System",
        email: entry.user_email,
        timestamp: entry.created_at,
        note: note,
        type: type,
      });
    });
  }

  // Deduplicate entries by timestamp and type
  const uniqueEntries = [];
  const seenKeys = new Set();

  for (const entry of entries) {
    if (!entry.timestamp) {
      uniqueEntries.push(entry);
      continue;
    }
    const key = `${entry.type}-${new Date(entry.timestamp).getTime()}`;
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueEntries.push(entry);
    }
  }

  // Sort by timestamp ascending
  return uniqueEntries.sort((a, b) => {
    if (!a.timestamp) return -1;
    if (!b.timestamp) return 1;
    return new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
  });
};

export const TrackerPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState<any[]>([]);
  const [project, setProject] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [hitlCheckpoints, setHitlCheckpoints] = useState<any[]>([]);
  const [isProcessingHitl, setIsProcessingHitl] = useState<string | null>(null);
  const [showScoringRules, setShowScoringRules] = useState(false);
  const [trackerMainView, setTrackerMainView] = useState<"QUEUE" | "LIFECYCLE">("QUEUE");
  const [activeTab, setActiveTab] = useState<"ACTIVE" | "RESOLVED">("ACTIVE");
  const [selectedItemIds, setSelectedItemIds] = useState<number[]>([]);
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [expandedCards, setExpandedCards] = useState<Set<number>>(new Set());

  const activeItems = items.filter((item: any) => item.status !== "RESOLVED");
  const resolvedItems = items.filter((item: any) => item.status === "RESOLVED");
  const pendingCheckpoints = useMemo(() => {
    return hitlCheckpoints.filter((cp: any) => cp.status === "PENDING_REVIEW");
  }, [hitlCheckpoints]);

  const activeTopPriority = useMemo(() => {
    if (activeItems.length === 0) return null;

    // Sort active items by execution priority
    const sortedActive = [...activeItems].sort((a, b) => {
      const aPriority = a.execution_priority_score || a.risk_score || 0;
      const bPriority = b.execution_priority_score || b.risk_score || 0;
      if (bPriority !== aPriority) return bPriority - aPriority;
      const aOrder = a.priority_order ?? 999;
      const bOrder = b.priority_order ?? 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return (b.risk_score || 0) - (a.risk_score || 0);
    });

    const topActive = sortedActive[0];

    // If project.highestActionPriority is present and matches an ACTIVE item, use it
    if (project?.highestActionPriority?.activity) {
      const actName = project.highestActionPriority.activity.toLowerCase().trim();
      const isResolved = resolvedItems.some((r) => {
        const rName = (r.name || r.deliverable || r.title || "").toLowerCase().trim();
        return rName === actName || (rName && (actName.includes(rName) || rName.includes(actName)));
      });

      if (!isResolved) {
        const activeMatch = sortedActive.find((a) => {
          const aName = (a.name || a.deliverable || a.title || "").toLowerCase().trim();
          return aName === actName || (aName && (actName.includes(aName) || aName.includes(actName)));
        });

        if (activeMatch) {
          return {
            id: activeMatch.id,
            activity: project.highestActionPriority.activity,
            reason: project.highestActionPriority.reason || activeMatch.recommended_action || "Highest priority active deliverable requiring immediate execution.",
            item: activeMatch,
          };
        }
      }
    }

    // Fall back to the top item in the active execution queue
    if (!topActive) return null;

    let reasonText = "";
    if (typeof topActive.reasoning === "string") {
      try {
        const parsed = JSON.parse(topActive.reasoning);
        reasonText = parsed.executive_summary || parsed.business_impact?.immediate || parsed.why_important || "";
      } catch {
        reasonText = topActive.reasoning;
      }
    } else if (topActive.reasoning && typeof topActive.reasoning === "object") {
      reasonText = topActive.reasoning.executive_summary || topActive.reasoning.business_impact?.immediate || topActive.reasoning.why_important || "";
    }
    if (!reasonText) {
      reasonText = topActive.recommended_action || "Prerequisites satisfied. Unblocked and ready for execution.";
    }

    return {
      id: topActive.id,
      activity: topActive.name || topActive.deliverable || topActive.title,
      reason: reasonText,
      item: topActive,
    };
  }, [project?.highestActionPriority, activeItems, resolvedItems]);

  const hasBaselineDoc = documents.some(
    (d) => d.document_type === "EL" || d.document_type === "IFA",
  );

  const currentTabItems = useMemo(() => {
    let base = activeTab === "ACTIVE" ? activeItems : resolvedItems;
    return [...base].sort((a, b) => {
      // Sort by execution priority first (highest = most urgent)
      const aPriority = a.execution_priority_score || a.risk_score || 0;
      const bPriority = b.execution_priority_score || b.risk_score || 0;
      if (bPriority !== aPriority) return bPriority - aPriority;
      // Then by priority_order (lower = higher priority)
      const aOrder = a.priority_order ?? 999;
      const bOrder = b.priority_order ?? 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      // Final tie-breaker: risk_score descending
      return (b.risk_score || 0) - (a.risk_score || 0);
    });
  }, [activeItems, resolvedItems, activeTab]);

  const fetchTrackerAndProject = async () => {
    try {
      const [trackerRes, projectRes, docsRes, hitlRes] = await Promise.all([
        apiClient.get(API_ENDPOINTS.TRACKER.LIST(id!)).catch(() => ({ data: { success: false, data: [] } })),
        apiClient.get(API_ENDPOINTS.PROJECTS.DETAIL(id!)).catch(() => ({ data: { success: false } })),
        apiClient.get(API_ENDPOINTS.DOCUMENTS.LIST(id!)).catch(() => ({ data: { success: false, data: [] } })),
        apiClient.get(API_ENDPOINTS.TRACKER.HITL_CHECKPOINTS(id!)).catch(() => ({ data: { success: false, data: [] } })),
      ]);
      if (trackerRes.data?.success) {
        setItems(trackerRes.data.data || []);
        if (trackerRes.data.data?.length > 0 && !selectedItem) {
          setSelectedItem(trackerRes.data.data[0]);
        }
      }
      if (projectRes.data?.success) setProject(projectRes.data.data);
      if (docsRes.data?.success) setDocuments(docsRes.data.data || []);
      if (hitlRes.data?.success) setHitlCheckpoints(hitlRes.data.data || []);
    } catch (error) {
      console.error("Failed to fetch tracker items or project details:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleHitlDecision = async (checkpointId: string, decision: "APPROVED" | "REJECTED") => {
    try {
      setIsProcessingHitl(checkpointId);
      const res = await apiClient.post(API_ENDPOINTS.TRACKER.HITL_DECIDE(id!, checkpointId), {
        decision,
        comments: decision === "APPROVED" ? "Approved by Engagement Manager" : "Rejected & alert suppressed by Engagement Manager"
      });
      if (res.data?.success) {
        toast.success(decision === "APPROVED" ? "Scope alert approved and client notification dispatched." : "Scope alert suppressed.");
        await fetchTrackerAndProject();
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || "Failed to process approval decision.");
    } finally {
      setIsProcessingHitl(null);
    }
  };

  useEffect(() => {
    fetchTrackerAndProject();
  }, [id]);

  const {
    isEvaluating,
    evaluationProgress,
    elapsedTime,
    startSSEStream,
    checkActiveProgress,
    resetProgress,
    cancelProgress,
    activeDocId,
    activeProjectId,
  } = useDocumentProgress();

  useEffect(() => {
    if (id) {
      checkActiveProgress(Number(id));
    }
  }, [id]);

  useEffect(() => {
    if (
      evaluationProgress?.status === "completed" &&
      Number(activeProjectId) === Number(id)
    ) {
      fetchTrackerAndProject();
    }
  }, [evaluationProgress?.status, activeProjectId, id]);

  // When activeTab changes, select the first element of the new tab
  useEffect(() => {
    setSelectedItemIds([]);
    const base = activeTab === "ACTIVE" ? activeItems : resolvedItems;
    const sorted = [...base].sort((a, b) => {
      const aPriority = a.execution_priority_score || a.risk_score || 0;
      const bPriority = b.execution_priority_score || b.risk_score || 0;
      if (bPriority !== aPriority) return bPriority - aPriority;
      const aOrder = a.priority_order ?? 999;
      const bOrder = b.priority_order ?? 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return (b.risk_score || 0) - (a.risk_score || 0);
    });
    setSelectedItem(sorted[0] || null);
  }, [activeTab]);

  // When items update, sync selectedItem or select the first element if current selected item is missing from active tab
  useEffect(() => {
    if (items.length > 0) {
      const base = activeTab === "ACTIVE" ? activeItems : resolvedItems;
      const sorted = [...base].sort((a, b) => {
        const aPriority = a.execution_priority_score || a.risk_score || 0;
        const bPriority = b.execution_priority_score || b.risk_score || 0;
        if (bPriority !== aPriority) return bPriority - aPriority;
        const aOrder = a.priority_order ?? 999;
        const bOrder = b.priority_order ?? 999;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return (b.risk_score || 0) - (a.risk_score || 0);
      });

      if (selectedItem) {
        const updated = items.find((i: any) => i.id === selectedItem.id);
        const isStillInTab = sorted.some((i: any) => i.id === selectedItem.id);
        if (isStillInTab && updated) {
          setSelectedItem(updated);
        } else {
          setSelectedItem(sorted[0] || null);
        }
      } else {
        setSelectedItem(sorted[0] || null);
      }
    }
  }, [items]);

  const toggleSelectItem = (itemId: number) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId)
        ? prev.filter((id) => id !== itemId)
        : [...prev, itemId],
    );
  };

  const toggleCardExpand = (itemId: number) => {
    setExpandedCards((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const generateExportHtml = (itemsToExport: any[], title: string) => {
    const projectName = project?.project_name || "Project Details";
    const userName = user?.name || "System User";
    const userEmail = user?.email || "";
    const exportTime = new Date().toLocaleString();
    const startDate = project?.start_date
      ? new Date(project.start_date).toLocaleDateString(undefined, {
          dateStyle: "medium",
        })
      : "N/A";
    const endDate = project?.end_date
      ? new Date(project.end_date).toLocaleDateString(undefined, {
          dateStyle: "medium",
        })
      : "N/A";

    return `
      <html>
        <head>
          <title>${projectName} - ${title}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 40px; color: #1f2937; line-height: 1.5; background-color: #ffffff; }
            .header { border-bottom: 2px solid #0891b2; padding-bottom: 16px; margin-bottom: 24px; }
            h1 { font-size: 24px; font-weight: 800; color: #0f172a; margin: 0 0 8px 0; }
            .header-meta { font-size: 13px; color: #4b5563; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; }
            .meta-item { display: flex; gap: 6px; }
            .meta-label { font-weight: 600; color: #374151; }
            h2 { font-size: 18px; font-weight: bold; color: #1f2937; margin-top: 30px; margin-bottom: 15px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
            .cards-list { display: flex; flex-direction: column; gap: 16px; }
            .card { border: 1px solid #e5e7eb; padding: 18px; border-radius: 12px; background-color: #f8fafc; page-break-inside: avoid; margin-bottom: 16px; }
            .card-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
            .card-title { font-weight: 700; font-size: 16px; color: #0f172a; margin: 0; }
            .badges { display: flex; gap: 8px; align-items: center; }
            .badge { font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 12px; text-transform: uppercase; }
            .badge-low { background-color: #d1fae5; color: #065f46; }
            .badge-medium { background-color: #fef3c7; color: #92400e; }
            .badge-high { background-color: #ffedd5; color: #9a3412; }
            .badge-critical { background-color: #fee2e2; color: #991b1b; }
            .badge-resolved { background-color: #e0f2fe; color: #0369a1; border: 1px solid #7dd3fc; }
            .badge-type { background-color: #f1f5f9; color: #475569; font-weight: 600; text-transform: none; }
            .card-meta-line { font-size: 12px; color: #64748b; margin-bottom: 12px; display: flex; gap: 16px; }
            .reason-box { background-color: #f1f5f9; padding: 12px; border-left: 4px solid #0891b2; font-size: 12px; border-radius: 6px; color: #334155; line-height: 1.6; }
            .reason-title { font-weight: bold; margin-bottom: 4px; color: #0f172a; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
            .resolution-box { background-color: #f0fdf4; padding: 12px; border-left: 4px solid #16a34a; font-size: 12px; border-radius: 6px; color: #14532d; line-height: 1.6; margin-top: 12px; }
            .resolution-meta { font-size: 11px; color: #166534; margin-top: 6px; padding-top: 6px; border-top: 1px dashed #bbf7d0; display: flex; gap: 16px; }
            .audit-section { margin-top: 12px; border-top: 1px dashed #e5e7eb; padding-top: 12px; }
            .audit-entry { font-size: 11px; color: #6b7280; margin-bottom: 8px; padding-left: 10px; border-left: 2px solid #d1d5db; }
            .audit-action { font-weight: bold; color: #111827; }
            @media print {
              body { padding: 0; }
              @page { margin: 1.5cm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${projectName} &mdash; ${title}</h1>
            <div class="header-meta">
              <div class="meta-item"><span class="meta-label">Project Name:</span> <span>${projectName}</span></div>
              <div class="meta-item"><span class="meta-label">Exported By:</span> <span>${userName} ${userEmail ? `(${userEmail})` : ""}</span></div>
              <div class="meta-item"><span class="meta-label">Start Date:</span> <span>${startDate}</span></div>
              <div class="meta-item"><span class="meta-label">End Date:</span> <span>${endDate}</span></div>
              <div class="meta-item"><span class="meta-label">Exported At:</span> <span>${exportTime}</span></div>
              <div class="meta-item"><span class="meta-label">Total Risks:</span> <span>${itemsToExport.length}</span></div>
            </div>
          </div>
          
          <div class="cards-list">
            ${
              itemsToExport.length === 0
                ? `<p style="color: #64748b; font-style: italic; text-align: center; margin-top: 40px; font-size: 14px;">No risk items found.</p>`
                : itemsToExport
                    .map((item) => {
                      const level = item.risk_level || "LOW";
                      const levelClass = level.toLowerCase();
                      const categoryLabel =
                        categoryLabels[item.risk_category] ||
                        categoryLabels.GENERAL;
                      const typeLabel =
                        typeLabels[item.item_type] || item.item_type;
                      const { narratives: expNarratives, legacyDescription: expLegacy } = extractPmoNarratives(item.reasoning);
                      const description = expNarratives.executive_summary || expLegacy || item.reasoning || "";
                      const detailedReasoning = expNarratives.gap_analysis || expNarratives.why_important || "";
                      const auditTrail = buildAuditTrail(item);
                      return `
                <div class="card">
                  <div class="card-header">
                    <h3 class="card-title">${item.name}</h3>
                    <div class="badges">
                      <span class="badge badge-type">${typeLabel}</span>
                      <span class="badge badge-${levelClass}">${level} (${item.risk_score}/100)</span>
                      ${item.status === "RESOLVED" ? `<span class="badge badge-resolved">Resolved</span>` : ""}
                    </div>
                  </div>
                  <div class="card-meta-line">
                    <span><strong>Category:</strong> ${categoryLabel}</span>
                    <span><strong>Source Document:</strong> ${item.document_name || "N/A"}</span>
                    <span><strong>Detected At:</strong> ${formatTimestamp(item.created_at)}</span>
                  </div>
                  ${description ? `<div class="reason-box"><div class="reason-title">Risk Description</div><div>${description}</div>${detailedReasoning ? `<div class="reason-title" style="margin-top:10px;color:#475569;">AI Reasoning</div><div style="font-size:11.5px;color:#475569;">${detailedReasoning}</div>` : ""}</div>` : ""}
                  ${item.status === "RESOLVED" ? `<div class="resolution-box"><div class="reason-title" style="color:#14532d;">Resolution</div><div>${item.resolution}</div>${item.resolved_by_name || item.resolved_at ? `<div class="resolution-meta">${item.resolved_by_name ? `<span><strong>By:</strong> ${item.resolved_by_name}</span>` : ""}${item.resolved_at ? `<span><strong>At:</strong> ${formatTimestamp(item.resolved_at, { full: true })}</span>` : ""}</div>` : ""}</div>` : ""}
                  <div class="audit-section"><strong style="font-size:11px;text-transform:uppercase;color:#6b7280;">Audit Trail</strong>${auditTrail.map((e) => `<div class="audit-entry"><span class="audit-action">${e.action}</span> &mdash; ${e.actor}${e.email ? ` (${e.email})` : ""} &mdash; ${formatTimestamp(e.timestamp, { full: true })}${e.note ? `<div style="margin-top:3px;color:#9ca3af;">${e.note}</div>` : ""}</div>`).join("")}</div>
                </div>
              `;
                    })
                    .join("")
            }
          </div>
        </body>
      </html>
    `;
  };

  const handleExportSingle = (item: any, format: "pdf" | "docx") => {
    const title = `${item.name} Report`;
    const htmlContent = generateExportHtml([item], title);
    if (format === "pdf") {
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        toast.warning("Pop-up blocked! Please allow pop-ups for this site.");
        return;
      }
      const scriptToAdd = `<script>window.onload=function(){window.print();setTimeout(function(){window.close();},500);};<\/script>`;
      printWindow.document.write(
        htmlContent.replace("</body>", `${scriptToAdd}</body>`),
      );
      printWindow.document.close();
    } else {
      const blob = new Blob(["\ufeff" + htmlContent], {
        type: "application/msword",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${item.name.replace(/\s+/g, "_")}_Risk_Report.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const handleExportBatch = (
    itemsToExport: any[],
    format: "pdf" | "docx",
    reportTitle: string,
  ) => {
    if (itemsToExport.length === 0) {
      toast.warning("No items selected to export.");
      return;
    }
    const htmlContent = generateExportHtml(itemsToExport, reportTitle);
    if (format === "pdf") {
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        toast.warning("Pop-up blocked! Please allow pop-ups for this site.");
        return;
      }
      const scriptToAdd = `<script>window.onload=function(){window.print();setTimeout(function(){window.close();},500);};<\/script>`;
      printWindow.document.write(
        htmlContent.replace("</body>", `${scriptToAdd}</body>`),
      );
      printWindow.document.close();
    } else {
      const blob = new Blob(["\ufeff" + htmlContent], {
        type: "application/msword",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${reportTitle.replace(/\s+/g, "_")}_Report.doc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const [resolveModalState, setResolveModalState] = useState<{
    isOpen: boolean;
    itemId: number | null;
  }>({ isOpen: false, itemId: null });
  const [reactivateModalState, setReactivateModalState] = useState<{
    isOpen: boolean;
    itemId: number | null;
  }>({ isOpen: false, itemId: null });
  const [resolutionText, setResolutionText] = useState("");
  const [isResolving, setIsResolving] = useState(false);
  const [isReactivating, setIsReactivating] = useState(false);

  const openResolveModal = (itemId: number) => {
    setResolveModalState({ isOpen: true, itemId });
    setResolutionText("");
  };

  const submitResolve = async () => {
    if (!resolutionText.trim() || resolveModalState.itemId === null) return;
    setIsResolving(true);
    try {
      const res = await apiClient.post(
        API_ENDPOINTS.TRACKER.RESOLVE(id!, resolveModalState.itemId.toString()),
        { resolution: resolutionText, status: "RESOLVED" },
      );
      if (res.data.success) {
        const updatedItem = res.data.data;
        fetchTrackerAndProject();
        if (selectedItem?.id === resolveModalState.itemId) {
          setSelectedItem({ ...selectedItem, ...updatedItem });
        }
        setResolveModalState({ isOpen: false, itemId: null });
        toast.success("Tracker item resolved successfully.");
      }
    } catch (error) {
      toast.error("Failed to resolve item.");
    } finally {
      setIsResolving(false);
    }
  };

  const openReactivateModal = (itemId: number) => {
    setReactivateModalState({ isOpen: true, itemId });
  };

  const confirmReactivate = async () => {
    if (reactivateModalState.itemId === null) return;
    setIsReactivating(true);
    try {
      const res = await apiClient.post(
        API_ENDPOINTS.TRACKER.REACTIVATE(id!, reactivateModalState.itemId.toString()),
      );
      if (res.data.success) {
        const updatedItem = res.data.data;
        fetchTrackerAndProject();
        if (selectedItem?.id === reactivateModalState.itemId) {
          setSelectedItem({
            ...selectedItem,
            ...updatedItem,
            status: "OPEN",
            risk_status: "OPEN",
            resolution: null,
            resolved_by_name: null,
            resolved_at: null,
          });
        }
        setReactivateModalState({ isOpen: false, itemId: null });
        toast.success("Tracker item reactivated.");
      }
    } catch (error) {
      toast.error("Failed to reactivate item.");
    } finally {
      setIsReactivating(false);
    }
  };

  const [isConfirmingSuggestion, setIsConfirmingSuggestion] = useState(false);
  const [isDismissingSuggestion, setIsDismissingSuggestion] = useState(false);

  const handleConfirmSuggestion = async (itemId: number) => {
    setIsConfirmingSuggestion(true);
    try {
      const res = await apiClient.post(
        API_ENDPOINTS.TRACKER.CONFIRM_RESOLUTION(id!, itemId.toString()),
      );
      if (res.data.success) {
        const updatedItem = res.data.data;
        fetchTrackerAndProject();
        if (selectedItem?.id === itemId) {
          setSelectedItem({
            ...selectedItem,
            ...updatedItem,
            status: "RESOLVED",
            risk_status: "RESOLVED",
            resolution: "Confirmed by PM",
          });
        }
        toast.success("Resolution suggestion confirmed.");
      }
    } catch (error) {
      toast.error("Failed to confirm resolution suggestion.");
    } finally {
      setIsConfirmingSuggestion(false);
    }
  };

  const handleDismissSuggestion = async (itemId: number) => {
    setIsDismissingSuggestion(true);
    try {
      const res = await apiClient.post(
        API_ENDPOINTS.TRACKER.DISMISS_SUGGESTION(id!, itemId.toString()),
      );
      if (res.data.success) {
        const updatedItem = res.data.data;
        fetchTrackerAndProject();
        if (selectedItem?.id === itemId) {
          setSelectedItem({
            ...selectedItem,
            ...updatedItem,
            risk_status: "OPEN",
          });
        }
        toast.info("Resolution suggestion dismissed.");
      }
    } catch (error) {
      toast.error("Failed to dismiss resolution suggestion.");
    } finally {
      setIsDismissingSuggestion(false);
    }
  };

  const handleDownloadDocument = async (
    documentId: number,
    documentName: string,
  ) => {
    try {
      const response = await apiClient.get(
        API_ENDPOINTS.DOCUMENTS.DOWNLOAD(id!, documentId.toString()),
        { responseType: "blob" },
      );
      const contentType =
        (response.headers["content-type"] as string) ||
        "application/octet-stream";
      const blob = new Blob([response.data], { type: contentType });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", documentName);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to download document:", error);
      toast.error("Failed to download document.");
    }
  };

  const [showExportDropdown, setShowExportDropdown] = useState(false);

  // ---- Process Status Document Modal State ----
  const [processing, setProcessing] = useState(false);
  const [showProcessModal, setShowProcessModal] = useState(false);
  const [eligibleDocs, setEligibleDocs] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string>("");
  const [loadingDocs, setLoadingDocs] = useState(false);

  const [notification, setNotification] = useState<{
    message: string;
    type: "info" | "error" | "success";
  } | null>(null);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 15000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const showNotification = (
    message: string,
    type: "info" | "error" | "success" = "info",
  ) => {
    setNotification({ message, type });
  };

  const handleOpenProcessModal = async () => {
    setLoadingDocs(true);
    setShowProcessModal(true);
    try {
      const res = await apiClient.get(API_ENDPOINTS.DOCUMENTS.LIST(id!));
      if (res.data.success) {
        const docs = res.data.data.filter(
          (doc: any) =>
            doc.document_type !== "EL" &&
            doc.document_type !== "IFA" &&
            doc.processing_status === "COMPLETED",
        );
        // Sort so the latest uploaded MoM/Status Report is first
        docs.sort((a: any, b: any) => {
          const dateA = new Date(a.created_at || a.uploaded_at || 0).getTime();
          const dateB = new Date(b.created_at || b.uploaded_at || 0).getTime();
          if (dateB !== dateA) return dateB - dateA;
          return Number(b.id) - Number(a.id);
        });
        setEligibleDocs(docs);
        if (docs.length > 0) setSelectedDocId(String(docs[0].id));
        else setSelectedDocId("");
      }
    } catch (error) {
      showNotification("Failed to load documents", "error");
      setShowProcessModal(false);
    } finally {
      setLoadingDocs(false);
    }
  };

  const handleConfirmProcess = async () => {
    if (!selectedDocId) return;
    setProcessing(true);
    try {
      const docId = Number(selectedDocId);
      const documentName =
        eligibleDocs.find((d: any) => d.id === docId)?.document_name ||
        "Document";
      setShowProcessModal(false);
      setSelectedDocId("");
      showNotification("AI Evaluation started!", "success");
      startSSEStream(Number(id), docId, documentName);
    } catch (error: any) {
      showNotification(
        "Failed to start processing: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    } finally {
      setProcessing(false);
    }
  };

  const isCurrentProjectEvaluating =
    Boolean(
      isEvaluating ||
        evaluationProgress?.status === "running" ||
        evaluationProgress?.status === "pending" ||
        (evaluationProgress && evaluationProgress.status === "failed")
    ) && Number(activeProjectId) === Number(id);

  const isBaselineExtraction =
    isCurrentProjectEvaluating &&
    (evaluationProgress?.document_type === "EL" ||
      evaluationProgress?.document_type === "IFA" ||
      evaluationProgress?.document_type?.toUpperCase() === "EL" ||
      evaluationProgress?.document_type?.toUpperCase() === "IFA" ||
      [
        "Detect Sections",
        "Extract Candidates",
        "Classify Items",
        "Deduplicate",
        "Enrich Dates",
        "Save Draft",
        "Detecting Scope Sections",
        "Extracting Scope Candidates",
        "Classifying Scope Items",
        "Deduplicating Candidates",
        "Extracting Milestones & Deadlines",
        "Saving Baseline Draft",
        "Building Milestone Dependencies",
        "Detecting Recurring Commitments",
        "Detect Scope Sections",
        "Extract Deliverables",
        "Classify Scope Items",
        "Extract Milestones & Dates",
        "Finalize Baseline Draft",
      ].includes(evaluationProgress?.currentStage || ""));
  const currentSteps = isBaselineExtraction ? baselineSteps : steps;

  const getStepState = (index: number) => {
    if (!evaluationProgress) return index === 0 ? "running" : "pending";
    const status = evaluationProgress.status;
    const currentStage = evaluationProgress.currentStage || "";
    const rawProgress = evaluationProgress.progress || 0;

    if (status === "completed") return "completed";

    const activeIndex = isBaselineExtraction
      ? mapStageToBaselineStepIndex(currentStage, rawProgress)
      : mapStageToRiskStepIndex(currentStage, rawProgress);

    if (status === "failed") {
      if (index < activeIndex) return "completed";
      if (index === activeIndex) return "failed";
      return "pending";
    }

    if (index < activeIndex) return "completed";
    if (index === activeIndex) return "running";
    return "pending";
  };

  const renderProgressTimeline = () => {
    if (!evaluationProgress) return null;
    const status = evaluationProgress.status;
    const isFailed = status === "failed";
    const isCompleted = status === "completed";
    const errorText = evaluationProgress.error;

    // Monotonic step-based progress calculation (steady forward progression)
    const rawProgress = evaluationProgress.progress || 0;
    const activeStepIdx = isBaselineExtraction
      ? mapStageToBaselineStepIndex(evaluationProgress.currentStage || "", rawProgress)
      : mapStageToRiskStepIndex(evaluationProgress.currentStage || "", rawProgress);

    const stepMinProgress = [18, 40, 64, 86, 96][activeStepIdx] ?? 12;
    const overallProgress = isCompleted
      ? 100
      : isFailed
        ? rawProgress
        : Math.min(99, Math.max(stepMinProgress, rawProgress));

    return (
      <div className="w-full bg-white/80 dark:bg-[#0b0e17]/80 border border-border-subtle rounded-3xl p-8 backdrop-blur-md shadow-2xl relative overflow-hidden max-w-4xl mx-auto my-8 animate-fade-in-up">
        <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full bg-cyan-500/10 blur-[60px]" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 rounded-full bg-blue-500/10 blur-[60px]" />

        {isFailed && (
          <button
            onClick={resetProgress}
            className="absolute top-4 right-4 p-2 bg-bg-card/50 hover:bg-bg-hover border border-border-subtle/50 hover:border-border-strong rounded-lg text-text-muted hover:text-text-primary transition-colors cursor-pointer z-50 flex items-center justify-center"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-border-subtle/60 pb-6 mb-8">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-text-primary flex items-center gap-2">
              <Loader2
                className={`w-5 h-5 text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 ${isFailed ? "" : "animate-spin"}`}
              />
              {isFailed
                ? "Evaluation Failed"
                : isBaselineExtraction
                  ? "Baseline Scope Extraction in Progress..."
                  : "Analyzing Project Risks & Timeline..."}
            </h2>
            <p className="text-xs text-text-muted mt-1">
              {isFailed
                ? "An error occurred during evaluation."
                : isBaselineExtraction
                  ? "AI agents are analyzing and classifying contract scope sections and deliverables."
                  : "AI agents are running automated checks against your project baseline."}
            </p>
          </div>
          <div className="flex items-center gap-4 md:gap-6">
            <div className="text-right">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                Elapsed Time
              </p>
              <p className="text-lg font-black text-text-primary">
                {elapsedTime}s
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                Overall Progress
              </p>
              <p className="text-lg font-black text-cyan-600 dark:text-cyan-700 dark:text-cyan-400">
                {overallProgress}%
              </p>
            </div>
            {!isCompleted && !isFailed && (
              <button
                onClick={async () => {
                  await cancelProgress(Number(id), activeDocId || evaluationProgress?.document_id);
                  await fetchTrackerAndProject();
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 text-xs font-bold transition-all shadow-sm cursor-pointer ml-1"
                title="Stop running process and clean up temporary data"
              >
                <Square className="w-3.5 h-3.5 fill-rose-500/30" />
                <span>Stop Process</span>
              </button>
            )}
          </div>
        </div>

        <div className="mb-10">
          <div className="w-full h-3 bg-bg-card rounded-full border border-border-subtle/80 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${isFailed ? "from-rose-600 to-red-500 shadow-rose-500/20" : "from-blue-600 to-cyan-500 shadow-cyan-500/20"} shadow-lg transition-all duration-500 ease-out`}
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        </div>

        {isFailed && errorText && (
          <div className="mb-8 p-4 bg-rose-950/20 border border-rose-500/20 rounded-2xl flex gap-3 text-rose-200">
            <AlertCircle className="w-5 h-5 text-rose-500 dark:text-rose-700 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-rose-600 dark:text-rose-300">
                Failure Reason
              </p>
              <p className="text-[11px] text-text-muted mt-1 font-mono leading-relaxed">
                {errorText}
              </p>
            </div>
          </div>
        )}

        <div className="relative border-l border-border-subtle/80 ml-4 pl-8 space-y-8">
          {currentSteps.map((step, idx) => {
            const state = getStepState(idx);
            let iconElement;
            let iconBgClass = "";
            let textClass = "text-text-muted";

            if (state === "completed") {
              iconElement = (
                <CheckCheck className="w-4 h-4 text-text-primary" />
              );
              iconBgClass =
                "bg-gradient-to-r from-emerald-500 to-teal-500 border-transparent scale-100";
              textClass = "text-text-primary";
            } else if (state === "running") {
              iconElement = (
                <Loader2 className="w-4 h-4 text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 animate-spin" />
              );
              iconBgClass =
                "bg-bg-base border-[#00e5ff] scale-110 shadow-lg shadow-cyan-500/10";
              textClass = "text-text-primary font-bold";
            } else if (state === "failed") {
              iconElement = <X className="w-4 h-4 text-text-primary" />;
              iconBgClass =
                "bg-red-600 shadow-lg shadow-rose-500/20 border-transparent scale-100";
              textClass =
                "text-rose-500 dark:text-rose-700 dark:text-rose-400 font-bold";
            } else {
              iconElement = <Circle className="w-3 h-3 text-gray-750" />;
              iconBgClass = "bg-bg-base border-border-subtle scale-90";
              textClass = "text-gray-600";
            }

            const details = evaluationProgress.details || {};
            let detailSummary = null;
            if (state === "completed" || state === "running") {
              if (
                step.metricKey === "matched_activities" &&
                details.matched_activities !== undefined
              ) {
                detailSummary = (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 rounded-md mt-1.5 animate-fadeIn">
                    ✓ {details.matched_activities} Matched Activities
                  </span>
                );
              } else if (
                step.metricKey === "oos_activities" &&
                details.oos_activities !== undefined
              ) {
                const count = details.oos_activities;
                detailSummary = (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 ${count > 0 ? "bg-rose-500/15 text-rose-500 dark:text-rose-700 dark:text-rose-400 border border-rose-500/25" : "bg-bg-hover text-text-muted border-slate-300 dark:border-gray-750"} rounded-md mt-1.5 animate-fadeIn`}
                  >
                    {count > 0
                      ? `⚠ ${count} Suspected Out-of-Scope`
                      : "No out-of-scope activities"}
                  </span>
                );
              } else if (
                step.metricKey === "delayed_deliverables" &&
                details.delayed_deliverables !== undefined
              ) {
                const count = details.delayed_deliverables;
                detailSummary = (
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 ${count > 0 ? "bg-amber-500/15 text-amber-500 dark:text-amber-400 border border-amber-500/25" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25"} rounded-md mt-1.5 animate-fadeIn`}
                  >
                    {count > 0
                      ? `🕒 ${count} Delayed Deliverables`
                      : "✓ Deliverables on track"}
                  </span>
                );
              }
            }

            return (
              <div
                key={step.key}
                className="relative transition-all duration-300"
              >
                <div
                  className={`absolute -left-12 top-1.5 w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-500 ${iconBgClass}`}
                >
                  {iconElement}
                </div>
                <div>
                  <h4
                    className={`text-sm font-semibold tracking-wide flex items-center gap-2 ${textClass}`}
                  >
                    {step.name}
                    {state === "running" && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 bg-cyan-500/10 text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 border border-cyan-500/25 rounded uppercase tracking-wider animate-pulse">
                        Running
                      </span>
                    )}
                  </h4>
                  <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                    {step.desc}
                  </p>
                  {detailSummary}
                </div>
              </div>
            );
          })}
        </div>

        {/* Processing Duration Notice */}
        <div className="mt-8 pt-4 border-t border-border-subtle/50 flex items-start gap-2.5 text-text-muted text-xs leading-relaxed bg-bg-card/40 p-3.5 rounded-2xl border border-border-subtle/30">
          <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-text-primary">Note:</strong> Evaluation processing time typically takes from a few seconds to a few minutes depending on document size, token density, internet speed, and LLM model response speed.
          </span>
        </div>
      </div>
    );
  };

  if (loading) return <Loader message="Loading risk tracker & audits..." />;

  // ─── Audit Trail Right Panel ───
  const AuditTrailPanel = ({ item }: { item: any }) => {
    const auditEntries = buildAuditTrail(item);
    const level = item.risk_level || "LOW";
    const levelStyle = riskLevelConfig[level] || riskLevelConfig.LOW;
    const categoryLabel =
      item.risk_origin ||
      categoryLabels[item.risk_category] ||
      categoryLabels.GENERAL;
    const isResolved = item.status === "RESOLVED";
    const typeLabel = typeLabels[item.item_type] || item.item_type;

    const { narratives, legacyDescription } = extractPmoNarratives(item.reasoning);

    const auditIconMap: Record<string, React.ReactNode> = {
      created: <Activity className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />,
      resolved: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />,
      reactivated: <RotateCcw className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />,
      updated: <TrendingUp className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" />,
      suggested: <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
      confirmed: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />,
      dismissed: <X className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400" />,
    };

    const auditColorMap: Record<string, string> = {
      created: "border-cyan-500/30 bg-cyan-500/5",
      resolved: "border-emerald-500/30 bg-emerald-500/5",
      reactivated: "border-amber-500/30 bg-amber-500/5",
      updated: "border-purple-500/30 bg-purple-500/5",
      suggested: "border-amber-500/40 bg-amber-500/10 dark:border-amber-500/30 dark:bg-amber-500/5",
      confirmed: "border-emerald-500/30 bg-emerald-500/5",
      dismissed: "border-slate-300 dark:border-gray-700 bg-slate-50 dark:bg-gray-800/30",
    };

    const auditDotMap: Record<string, string> = {
      created: "bg-cyan-400",
      resolved: "bg-emerald-400",
      reactivated: "bg-amber-400",
      updated: "bg-purple-400",
      suggested: "bg-amber-500 animate-pulse",
      confirmed: "bg-emerald-500",
      dismissed: "bg-slate-400 dark:bg-gray-600",
    };
    return (
      <div className="h-full flex flex-col overflow-hidden min-h-0">
        {/* ── Risk Detail Header ── */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-200 dark:border-white/[0.06] flex-shrink-0">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${levelStyle.dot}`}
              />
              <span
                className={`text-[9px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded border ${levelStyle.bg} ${levelStyle.text} ${levelStyle.border}`}
              >
                {level}
              </span>
              <span className="text-[9px] font-bold text-text-muted bg-bg-hover/60 border border-border-strong/40 px-1.5 py-0.5 rounded uppercase tracking-wide">
                {typeLabel}
              </span>
              {item.status === "RESOLVED" && (
                <span className="text-[9px] font-black px-1.5 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 rounded uppercase tracking-wide">
                  ✓ Resolved
                </span>
              )}
              {item.status !== "RESOLVED" && (item.risk_status === "PENDING_CONFIRMATION" || narratives.pending_suggestion) && (
                <span className="text-[9px] font-black px-2 py-0.5 bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 rounded uppercase tracking-wide flex items-center gap-1 animate-pulse">
                  <Sparkles className="w-2.5 h-2.5" /> Pending Confirmation
                </span>
              )}
            </div>
            {/* Score badge — show execution priority and risk severity for active items only */}
            {!isResolved && (() => {
              const execScore = item.execution_priority_score || item.risk_score || 0;
              const sevScore = item.risk_score || 0;
              const displayScore = execScore;
              const scoreColor = displayScore >= 70 ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" : displayScore >= 40 ? "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20" : displayScore >= 20 ? "bg-yellow-500/10 text-amber-700 dark:text-yellow-400 border-yellow-500/20" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
              return (
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <div className={`text-sm font-black font-mono px-2 py-1 rounded-lg border ${scoreColor}`}>
                    {displayScore}/100
                  </div>
                  {sevScore !== execScore && sevScore > 0 && (
                    <span className="text-[8px] text-slate-400 dark:text-gray-500 font-mono">Severity: {sevScore}</span>
                  )}
                </div>
              );
            })()}
          </div>

          <h2 className="text-sm font-bold text-text-primary leading-snug mb-3">
            {item.title || item.name || `${typeLabel} #${item.id}`}
          </h2>

          {/* Meta Grid */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <div>
              <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                Risk Origin
              </p>
              <p className="text-[10px] font-semibold text-text-secondary">
                {categoryLabel}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                Risk ID
              </p>
              <p className="text-[10px] font-mono font-semibold text-text-secondary">
                #{item.id}
              </p>
            </div>
            {item.created_at && (
              <div>
                <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                  Detected
                </p>
                <p className="text-[10px] text-slate-500 dark:text-gray-400">
                  {formatTimestamp(item.created_at)}
                </p>
              </div>
            )}
            {isResolved && item.resolved_at && (
              <div>
                <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                  Resolved
                </p>
                <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                  {formatTimestamp(item.resolved_at)}
                </p>
              </div>
            )}
            {isResolved && item.previous_highest_score != null && (
              <div>
                <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                  Peak Score
                </p>
                <p className="text-[10px] font-mono font-semibold text-orange-600 dark:text-orange-400">
                  {item.previous_highest_score}/100
                </p>
              </div>
            )}
            {!!item.is_out_of_scope && (
              <div>
                <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-0.5">
                  Scope
                </p>
                <span className="text-[9px] font-black px-1.5 py-0.5 bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 rounded">
                  OUT-OF-SCOPE
                </span>
              </div>
            )}
            {(item.critic_agreed != null || item.reflexion_revisions != null) && (
              <div className="col-span-2 mt-1">
                <p className="text-[9px] font-bold text-slate-400 dark:text-gray-600 uppercase tracking-widest mb-1">
                  Actor-Critic Verification
                </p>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px]">
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    <strong>Consensus Verified</strong> ({item.reflexion_revisions || 0} revisions) &middot; Baseline Grounded
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pr-4 py-4 space-y-4 min-h-0">
          
          {/* Pending Confirmation Suggestion Banner */}
          {!isResolved && (item.risk_status === "PENDING_CONFIRMATION" || narratives.pending_suggestion) && (
            <div className="p-4 rounded-xl bg-amber-500/10 border-2 border-amber-500/40 dark:bg-amber-500/[0.08] dark:border-amber-500/30 shadow-lg shadow-amber-500/5">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      Resolution Suggested by AI
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 uppercase">
                        Pending Confirmation
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-gray-400">
                      Source: <span className="font-semibold">{narratives.pending_suggestion?.source || "RiskReconciliation"}</span>
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 my-3 pl-1">
                {narratives.pending_suggestion?.reason && (
                  <p className="text-[11px] text-slate-700 dark:text-gray-200 leading-relaxed font-medium">
                    <span className="font-bold text-slate-900 dark:text-gray-100">Reason:</span> {narratives.pending_suggestion.reason}
                  </p>
                )}
                {narratives.pending_suggestion?.evidence && (
                  <p className="text-[11px] text-slate-600 dark:text-gray-300 italic leading-relaxed">
                    <span className="font-bold text-slate-900 dark:text-gray-100 not-italic">Evidence:</span> "{narratives.pending_suggestion.evidence}"
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 pt-2.5 border-t border-amber-500/20">
                <button
                  onClick={() => handleConfirmSuggestion(item.id)}
                  disabled={isConfirmingSuggestion || isDismissingSuggestion}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/10 active:scale-[0.98] disabled:opacity-50"
                >
                  {isConfirmingSuggestion ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Confirm Resolution
                </button>
                <button
                  onClick={() => handleDismissSuggestion(item.id)}
                  disabled={isConfirmingSuggestion || isDismissingSuggestion}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 rounded-lg text-xs font-bold transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                >
                  {isDismissingSuggestion ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <X className="w-3.5 h-3.5" />
                  )}
                  Dismiss Suggestion
                </button>
              </div>
            </div>
          )}

          {/* EL Comparison Feature */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Commitment (from EL) */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <FileText className="w-3 h-3" /> Commitment (from EL)
              </p>
              <div className="space-y-2">
                <div>
                  <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Commitment</p>
                  <p className="text-[11px] font-medium text-slate-700 dark:text-gray-200">{item.deliverable || item.title || item.name || narratives.original_contract_sentence || "Contract Commitment"}</p>
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Planned Finish</p>
                  <p className="text-[11px] font-medium text-slate-700 dark:text-gray-200">{item.expected_date && item.expected_date !== "Unknown" ? item.expected_date : (item.deadline || "TBD")}</p>
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Owner</p>
                  <p className="text-[11px] font-medium text-slate-700 dark:text-gray-200">{item.dependency_owner || item.owner || narratives.owner || "Internal"}</p>
                </div>
              </div>
            </div>

            {/* Current Status (from MoM) */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <Activity className="w-3 h-3" /> Current Status (from MoM)
              </p>
              <div className="space-y-2">
                <div>
                  <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Current Status</p>
                  <p className="text-[11px] font-medium text-slate-700 dark:text-gray-200">
                    {item.progress !== null && item.progress !== undefined ? `${item.progress}% Complete` : (item.execution_status || item.current_status || item.status || "UNKNOWN").replace(/_/g, " ")}
                  </p>
                </div>
                {(narratives.mom_evidence || (item.blockers && item.blockers.length > 0)) && (
                  <div>
                    <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">
                      {item.blockers && item.blockers.length > 0 ? "Blockers" : "Latest Evidence"}
                    </p>
                    <p className="text-[11px] font-medium text-slate-700 dark:text-gray-300 italic">
                      {item.blockers && item.blockers.length > 0 ? item.blockers.join(", ") : `"${narratives.mom_evidence}"`}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          {/* Commitment Assessment */}
          <div className={`p-3 rounded-xl border ${item.delay_days > 0 || item.current_status === "BLOCKED" || item.execution_status === "WAITING_ON_CUSTOMER" ? 'bg-orange-500/5 border-orange-500/30 dark:bg-orange-500/[0.04] dark:border-orange-500/20' : 'bg-emerald-500/5 border-emerald-500/30 dark:bg-emerald-500/[0.04] dark:border-emerald-500/20'}`}>
            <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
              <CheckCircle2 className="w-3 h-3" /> Commitment Assessment
            </p>
            <div className="flex gap-4 items-start">
              <div className="shrink-0 min-w-[120px]">
                <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Commitment Status</p>
                <p className={`text-[11px] font-bold mt-0.5 ${item.delay_days > 0 || item.current_status === "BLOCKED" ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {item.delay_days > 0 ? `At Risk (${item.delay_days} days)` : item.current_status === "BLOCKED" ? "Blocked" : "On Track"}
                </p>
              </div>
              <div>
                <p className="text-[9px] text-slate-400 dark:text-gray-500 uppercase mb-0.5">Reason</p>
                <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed mt-0.5">
                  {(item.delay_days > 0 || item.current_status === "BLOCKED" || item.execution_status === "WAITING_ON_CUSTOMER") ? (narratives.gap_analysis || narratives.executive_summary || legacyDescription || "Commitment is currently obstructed by active execution blockers.") : (narratives.executive_summary || narratives.gap_analysis || "Executing to plan.")}
                </p>
              </div>
            </div>
          </div>

          {!isResolved && narratives.executive_summary && (
            <div className="p-4 rounded-xl bg-cyan-50 border border-cyan-200 dark:bg-cyan-900/10 dark:border-cyan-500/20">
              <p className="text-[9px] font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <ShieldAlert className="w-3 h-3" /> Executive Summary
              </p>
              <p className="text-xs text-slate-800 dark:text-gray-300 leading-relaxed font-semibold">
                {narratives.executive_summary}
              </p>
            </div>
          )}

          {!isResolved && (narratives.original_contract_sentence || narratives.mom_evidence) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
                <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <FileText className="w-3 h-3" /> Contract Commitment (EL)
                </p>
                <div className="space-y-2">
                  <div>
                    <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase">Deliverable</span>
                    <p className="text-[11px] font-medium text-slate-700 dark:text-gray-300">{item.title || item.name || item.deliverable}</p>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase">Commitment</span>
                    <p className="text-[11px] text-slate-700 dark:text-gray-300 italic">"{narratives.original_contract_sentence || item.title || item.name}"</p>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
                <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                  <Activity className="w-3 h-3" /> Current Progress (MoM)
                </p>
                <div className="space-y-2">
                  <div>
                    <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase">Status</span>
                    <p className="text-[11px] font-medium text-slate-700 dark:text-gray-300">{item.status.replace(/_/g, " ")} {item.progress ? `(${item.progress}%)` : ""}</p>
                  </div>
                  {narratives.mom_evidence && (
                    <div>
                      <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase">Latest Update</span>
                      <p className="text-[11px] text-slate-700 dark:text-gray-300 italic">"{narratives.mom_evidence}"</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {!isResolved && narratives.gap_analysis && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 dark:bg-amber-500/[0.05] dark:border-amber-500/20">
              <p className="text-[9px] font-bold text-amber-700 dark:text-amber-500 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3" /> Gap Analysis
              </p>
              <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed font-medium">
                {narratives.gap_analysis}
              </p>
            </div>
          )}

          {!isResolved && narratives.why_important && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <Info className="w-3 h-3" /> Why is this important?
              </p>
              <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed">
                {narratives.why_important}
              </p>
            </div>
          )}

          {!isResolved && narratives.business_impact && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 dark:bg-rose-500/[0.05] dark:border-rose-500/20">
              <p className="text-[9px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <AlertTriangle className="w-3 h-3" /> Business Impact
              </p>
              <div className="space-y-3">
                {narratives.business_impact.immediate && (
                  <div>
                    <span className="text-[9px] text-rose-700/80 dark:text-rose-400/80 uppercase tracking-wider block mb-0.5">Immediate Impact</span>
                    <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed font-medium">{narratives.business_impact.immediate}</p>
                  </div>
                )}
                {narratives.business_impact.future && (
                  <div>
                    <span className="text-[9px] text-rose-700/80 dark:text-rose-400/80 uppercase tracking-wider block mb-0.5">Future Impact</span>
                    <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed">{narratives.business_impact.future}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {!isResolved && item.recommended_action && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/[0.05] dark:border-emerald-500/20">
              <p className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <CheckCheck className="w-3 h-3" /> Recommended Action
              </p>
              <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed font-medium">
                {item.recommended_action}
              </p>
            </div>
          )}

          {!isResolved && narratives.execution_chain && narratives.execution_chain.length > 0 && (
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 dark:bg-indigo-500/[0.05] dark:border-indigo-500/20">
              <p className="text-[9px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <ListOrdered className="w-3 h-3" /> Execution Flow
              </p>
              <div className="flex flex-col space-y-1">
                {narratives.execution_chain.map((step: any, idx: number) => {
                  const stepName = typeof step === 'string' ? step : step?.name || step?.title || step?.activity;
                  if (!stepName) return null;
                  return (
                    <div key={idx} className="flex items-start gap-2">
                      <div className="w-4 h-4 rounded-full bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/30 dark:border-indigo-500/40 flex items-center justify-center shrink-0 mt-0.5 z-10 text-[9px] font-black text-indigo-700 dark:text-indigo-400">
                        {idx + 1}
                      </div>
                      <span className="text-[11px] text-slate-700 dark:text-gray-300 font-medium py-0.5">{stepName}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!isResolved && narratives.ai_interpretation && (
            <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" /> AI Interpretation
              </p>
              <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed italic">
                {narratives.ai_interpretation}
              </p>
            </div>
          )}

          {/* Assessment History Progression (if multiple snapshots exist) */}
          {!isResolved && narratives.updatesHistory && narratives.updatesHistory.length > 1 && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-cyan-600 dark:text-cyan-400" /> Assessment History & Evidence Progression
              </p>
              <div className="space-y-2">
                {narratives.updatesHistory.map((hist, hIdx) => (
                  <div key={hIdx} className="p-2.5 rounded-lg bg-white dark:bg-gray-900/40 border border-slate-200/60 dark:border-white/[0.04]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400">{hist.phaseName}</span>
                    </div>
                    {hist.executive_summary && (
                      <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed font-medium mb-1">
                        {hist.executive_summary}
                      </p>
                    )}
                    {hist.mom_evidence && (
                      <p className="text-[10px] text-slate-500 dark:text-gray-400 italic">
                        Evidence: "{hist.mom_evidence}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legacy Rendering if missing narratives */}
          {!isResolved && !narratives._type && !narratives.executive_summary && legacyDescription && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 dark:bg-white/[0.02] dark:border-white/[0.06]">
              <p className="text-[9px] font-bold text-slate-500 dark:text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <Info className="w-3 h-3" /> Why is this a risk?
              </p>
              <p className="text-[11px] text-slate-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                {legacyDescription}
              </p>
            </div>
          )}

          {/* Resolution (if resolved) */}
          {item.status === "RESOLVED" && item.resolution && (
            <div className="p-3 rounded-xl bg-emerald-500/[0.04] border border-emerald-500/20">
              <p className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3" /> Resolution
              </p>
              <p className="text-[11px] text-text-secondary leading-relaxed">
                {item.resolution}
              </p>
              {(item.resolved_by_name || item.resolved_at) && (
                <div className="mt-2 pt-2 border-t border-emerald-500/15 flex flex-wrap gap-x-4 gap-y-1">
                  {item.resolved_by_name && (
                    <div className="flex items-center gap-1 text-[9px] text-text-muted">
                      <User className="w-2.5 h-2.5" />
                      <span className="font-semibold text-text-muted">
                        {item.resolved_by_name}
                      </span>
                      {item.resolved_by_email && (
                        <span>({item.resolved_by_email})</span>
                      )}
                    </div>
                  )}
                  {item.resolved_at && (
                    <div className="flex items-center gap-1 text-[9px] text-text-muted">
                      <Clock className="w-2.5 h-2.5" />
                      <span>
                        {formatTimestamp(item.resolved_at, { full: true })}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── FULL AUDIT TRAIL ── */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <ScrollText className="w-3.5 h-3.5 text-text-muted" />
              <p className="text-[9px] font-bold text-text-muted uppercase tracking-widest">
                Full Audit Trail
              </p>
              <span className="text-[8px] font-black px-1.5 py-0.5 bg-bg-hover border border-border-strong/50 text-text-muted rounded-full">
                {auditEntries.length} events
              </span>
            </div>

            <div className="relative">
              {/* vertical line */}
              <div className="absolute left-3.5 top-2 bottom-2 w-px bg-gradient-to-b from-slate-300 via-slate-200 to-transparent dark:from-gray-700/60 dark:via-gray-700/30" />

              <div className="space-y-3">
                {auditEntries.map((entry, idx) => (
                  <div key={entry.id} className="relative flex gap-3 pl-2">
                    {/* dot on timeline */}
                    <div
                      className={`relative z-10 w-4 h-4 rounded-full border-2 border-white dark:border-[#080b14] flex items-center justify-center shrink-0 mt-0.5 ${auditDotMap[entry.type] || "bg-bg-hover"}`}
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-white/80" />
                    </div>

                    {/* content */}
                    <div
                      className={`flex-1 p-3 rounded-xl border ${auditColorMap[entry.type] || "border-border-strong/30 bg-bg-base"} min-w-0`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {auditIconMap[entry.type]}
                          <span className="text-[10px] font-bold text-text-primary">
                            {entry.action}
                          </span>
                          {idx === 0 && (
                            <span className="text-[8px] font-black px-1 py-px bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border border-cyan-500/20 rounded uppercase tracking-wide">
                              Initial
                            </span>
                          )}
                          {idx === auditEntries.length - 1 &&
                            auditEntries.length > 1 && (
                              <span className="text-[8px] font-black px-1 py-px bg-slate-100 text-slate-600 dark:bg-bg-hover dark:text-text-muted border border-slate-300/30 dark:border-gray-600/30 rounded uppercase tracking-wide">
                                Latest
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Actor */}
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <User className="w-2.5 h-2.5 text-slate-400 dark:text-gray-600 shrink-0" />
                        <span className="text-[10px] text-text-muted font-medium">
                          {entry.actor}
                        </span>
                        {entry.email && (
                          <span className="text-[9px] text-slate-400 dark:text-gray-600">
                            ({entry.email})
                          </span>
                        )}
                      </div>

                      {/* Timestamp — full */}
                      {entry.timestamp && (
                        <div className="flex items-center gap-1.5 mb-2">
                          <Clock className="w-2.5 h-2.5 text-slate-400 dark:text-gray-600 shrink-0" />
                          <span className="text-[9px] text-text-muted font-mono">
                            {formatTimestamp(entry.timestamp, { full: true })}
                          </span>
                        </div>
                      )}

                      {/* Note */}
                      {entry.note && (
                        <p className="text-[10px] text-text-muted leading-relaxed border-t border-border-subtle pt-2 mt-1">
                          {entry.note}
                        </p>
                      )}

                      {/* Document link */}
                      {entry.document && entry.documentId && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <FileText className="w-2.5 h-2.5 text-slate-400 dark:text-gray-600 shrink-0" />
                          <span
                            className="text-[9px] text-text-muted truncate"
                            title={entry.document}
                          >
                            {entry.document}
                          </span>
                          <button
                            onClick={() =>
                              handleDownloadDocument(
                                entry.documentId!,
                                entry.document!,
                              )
                            }
                            className="flex items-center gap-0.5 text-[9px] text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 font-bold transition-colors cursor-pointer shrink-0"
                          >
                            <Download className="w-2.5 h-2.5" /> DL
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom padding */}
          <div className="pt-2 pb-1" />
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 bg-bg-base text-text-primary relative overflow-hidden min-h-screen">
      {/* Background Glows */}
      <div className="fixed top-[-20%] right-[-5%] w-[600px] h-[600px] rounded-full bg-cyan-500/5 blur-[150px] pointer-events-none" />
      <div className="fixed bottom-[-20%] left-[10%] w-[400px] h-[400px] rounded-full bg-blue-500/5 blur-[120px] pointer-events-none" />

      <div className="relative z-10 flex flex-col h-full min-h-screen">
        {/* ── Top Header Bar ── */}
        <div className="relative z-50 px-6 md:px-8 pt-6 md:pt-8 pb-5 border-b border-border-subtle bg-slate-50/80 dark:bg-[#080b14]/80 backdrop-blur-sm flex-shrink-0">
          <div className="max-w-[1600px] mx-auto flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
            {/* Breadcrumb + Title */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Link
                  to="/dashboard"
                  className="text-[10px] font-bold text-text-muted hover:text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 transition-colors uppercase tracking-wider"
                >
                  Cockpit
                </Link>
                <ChevronRight className="w-3 h-3 text-slate-400 dark:text-gray-650" />
                <Link
                  to="/projects"
                  className="text-[10px] font-bold text-text-muted hover:text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 transition-colors uppercase tracking-wider"
                >
                  Projects
                </Link>
                <ChevronRight className="w-3 h-3 text-slate-400 dark:text-gray-650" />
                <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 uppercase tracking-wider">
                  Risk Tracker
                </span>
              </div>
              <h1 className="font-display text-2xl md:text-3xl font-black tracking-tight text-text-primary flex items-center gap-3">
                <ShieldAlert className="w-7 h-7 text-rose-500 shrink-0" />
                Risk Tracker & Audit
              </h1>
              <p className="text-text-muted text-xs mt-1.5 leading-relaxed max-w-xl">
                Track compliance alerts, scope creep warnings, and delay risks
                with full audit trails.
              </p>
            </div>

            {/* Header Actions */}
            <div className="flex flex-wrap gap-2.5 items-center">
              {/* Scoring Rules Popover with smooth Hover & Click support */}
              <div
                className="relative group z-50"
                onMouseEnter={() => setShowScoringRules(true)}
                onMouseLeave={() => setShowScoringRules(false)}
              >
                <button
                  type="button"
                  onClick={() => setShowScoringRules(!showScoringRules)}
                  className="flex items-center gap-1.5 px-3 py-2 bg-bg-card border border-border-subtle hover:border-border-strong text-text-muted hover:text-cyan-600 dark:text-cyan-400 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-[0.98]"
                >
                  <Info className="w-3.5 h-3.5 shrink-0" /> Scoring Rules
                </button>

                {/* Click-outside backdrop when toggled open */}
                {showScoringRules && (
                  <div
                    className="fixed inset-0 z-40 pointer-events-auto"
                    onClick={() => setShowScoringRules(false)}
                  />
                )}

                {/* Tooltip Content on Hover / Toggle */}
                <div
                  className={`absolute right-0 top-full pt-2 w-80 sm:w-88 z-50 text-left transition-all duration-200 ${
                    showScoringRules
                      ? "opacity-100 translate-y-0 pointer-events-auto"
                      : "opacity-0 translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto"
                  }`}
                >
                  <div className="p-5 bg-bg-panel/98 border border-border-strong/40 rounded-2xl shadow-2xl backdrop-blur-2xl ring-1 ring-black/5 dark:ring-white/10">
                    <div className="flex justify-between items-center mb-3 border-b border-border-subtle pb-2">
                      <h4 className="font-bold text-sm text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                        <Info className="w-4 h-4 shrink-0" /> Item Risk Scoring Rules
                      </h4>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowScoringRules(false);
                        }}
                        className="text-text-muted hover:text-text-primary p-1 rounded-lg hover:bg-bg-hover transition-colors cursor-pointer"
                        title="Close"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="space-y-4 text-xs text-text-secondary max-h-[70vh] overflow-y-auto pr-1">
                      <p className="text-text-muted leading-relaxed font-medium">
                        Individual item scores (out of 100) are determined by these rules:
                      </p>
                      <div>
                        <span className="font-bold text-text-primary block mb-1">
                          Scope Creep (OutOfScope Agent)
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-text-muted font-medium">
                          <li>
                            <strong className="text-text-primary">80/100</strong>{" "}
                            for direct baseline violations.
                          </li>
                          <li>
                            <strong className="text-text-primary">50/100</strong>{" "}
                            for warnings or borderline items.
                          </li>
                        </ul>
                      </div>
                      <div>
                        <span className="font-bold text-text-primary block mb-1">
                          Timeline Delays & Risks
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-text-muted font-medium">
                          <li>
                            <strong className="text-text-primary">85/100</strong>{" "}
                            for critical delays or active blockers.
                          </li>
                          <li>
                            <strong className="text-text-primary">65/100</strong>{" "}
                            for high timeline risk deliverables.
                          </li>
                          <li>
                            <strong className="text-text-primary">45/100</strong>{" "}
                            for medium timeline risk.
                          </li>
                          <li>
                            <strong className="text-text-primary">15/100</strong>{" "}
                            for low timeline risk.
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* View Switcher: Risk Queue vs Lifecycle & History */}
              <div className="flex items-center gap-1 bg-surface/60 p-1 rounded-xl border border-border-subtle">
                <button
                  onClick={() => setTrackerMainView("QUEUE")}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    trackerMainView === "QUEUE"
                      ? "bg-accent text-white shadow-sm"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Risk Queue
                </button>
                <button
                  onClick={() => setTrackerMainView("LIFECYCLE")}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    trackerMainView === "LIFECYCLE"
                      ? "bg-accent text-white shadow-sm"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Lifecycle & History
                </button>
              </div>

              <button
                onClick={handleOpenProcessModal}
                disabled={
                  processing ||
                  isCurrentProjectEvaluating ||
                  project?.monitoring_status !== "ACTIVE"
                }
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 active:scale-[0.98] shadow-lg flex items-center gap-2 border ${
                  processing ||
                  isCurrentProjectEvaluating ||
                  project?.monitoring_status !== "ACTIVE"
                    ? "bg-bg-hover/40 border-border-subtle text-text-muted opacity-60 cursor-not-allowed shadow-none"
                    : "bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white border-blue-500/20 shadow-cyan-500/10 cursor-pointer"
                }`}
                title={
                  processing || isCurrentProjectEvaluating
                    ? "Evaluation is currently in progress..."
                    : project?.monitoring_status !== "ACTIVE"
                      ? "Project must be ACTIVE to evaluate documents"
                      : "Analyze Status Document"
                }
              >
                {processing || isCurrentProjectEvaluating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300" />
                    <span>Evaluating in Progress...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Analyze Status Document</span>
                  </>
                )}
              </button>

              {/* Export Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setShowExportDropdown(!showExportDropdown)}
                  disabled={items.length === 0}
                  className={`px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-2 border transition-all duration-200 active:scale-[0.98] shadow-lg ${
                    items.length === 0
                      ? "bg-bg-hover/40 border-border-subtle text-text-muted cursor-not-allowed"
                      : "bg-bg-card border-border-strong hover:border-border-strong text-text-secondary hover:text-text-primary cursor-pointer"
                  }`}
                >
                  <Download className="w-3.5 h-3.5 text-text-muted" />
                  <span>Export</span>
                  <span className="text-[9px] text-text-muted">▼</span>
                </button>
                {showExportDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowExportDropdown(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 w-56 bg-bg-base border border-border-subtle rounded-xl shadow-2xl backdrop-blur-md z-50 text-left p-2 space-y-1 animate-fade-in-up">
                      <div className="px-2.5 py-1 text-[10px] font-bold text-text-muted uppercase tracking-wider border-b border-border-subtle mb-1">
                        Active Risks
                      </div>
                      <button
                        onClick={() => {
                          handleExportBatch(
                            activeItems,
                            "pdf",
                            "All Active Risks",
                          );
                          setShowExportDropdown(false);
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs hover:bg-bg-card text-text-secondary hover:text-text-primary rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        All Active Risks (PDF)
                      </button>
                      <button
                        onClick={() => {
                          handleExportBatch(
                            activeItems,
                            "docx",
                            "All Active Risks",
                          );
                          setShowExportDropdown(false);
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs hover:bg-bg-card text-text-secondary hover:text-text-primary rounded-lg flex items-center gap-2 cursor-pointer transition-colors mb-2"
                      >
                        All Active Risks (Word)
                      </button>
                      {selectedItemIds.length > 0 && (
                        <>
                          <div className="px-2.5 py-1 text-[10px] font-bold text-cyan-500 uppercase tracking-wider border-b border-border-subtle mb-1">
                            Selected ({selectedItemIds.length})
                          </div>
                          <button
                            onClick={() => {
                              handleExportBatch(
                                activeItems.filter((i) =>
                                  selectedItemIds.includes(i.id),
                                ),
                                "pdf",
                                "Selected Active Risks",
                              );
                              setShowExportDropdown(false);
                            }}
                            className="w-full text-left px-2.5 py-2 text-xs bg-cyan-950/20 hover:bg-cyan-950/40 text-cyan-600 dark:text-cyan-300 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                          >
                            Selected (PDF)
                          </button>
                          <button
                            onClick={() => {
                              handleExportBatch(
                                activeItems.filter((i) =>
                                  selectedItemIds.includes(i.id),
                                ),
                                "docx",
                                "Selected Active Risks",
                              );
                              setShowExportDropdown(false);
                            }}
                            className="w-full text-left px-2.5 py-2 text-xs bg-cyan-950/20 hover:bg-cyan-950/40 text-cyan-600 dark:text-cyan-300 rounded-lg flex items-center gap-2 cursor-pointer transition-colors mb-2"
                          >
                            Selected (Word)
                          </button>
                        </>
                      )}
                      <div className="px-2.5 py-1 text-[10px] font-bold text-text-muted uppercase tracking-wider border-b border-border-subtle mb-1">
                        Resolved
                      </div>
                      <button
                        onClick={() => {
                          handleExportBatch(
                            resolvedItems,
                            "pdf",
                            "All Resolved Risks",
                          );
                          setShowExportDropdown(false);
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs hover:bg-bg-card text-text-secondary hover:text-text-primary rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        All Resolved (PDF)
                      </button>
                      <button
                        onClick={() => {
                          handleExportBatch(
                            resolvedItems,
                            "docx",
                            "All Resolved Risks",
                          );
                          setShowExportDropdown(false);
                        }}
                        className="w-full text-left px-2.5 py-2 text-xs hover:bg-bg-card text-text-secondary hover:text-text-primary rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        All Resolved (Word)
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Main Content ── */}
        {trackerMainView === "LIFECYCLE" ? (
          <div className="flex-1 p-6 overflow-y-auto">
            <RiskLifecycleView projectId={id!} />
          </div>
        ) : project?.monitoring_status !== "ACTIVE" ? (
          <div className="flex-1 flex items-center justify-center p-8 relative z-10">
            <div className="text-center py-20 bg-gradient-to-br from-bg-card to-bg-base border border-border-subtle rounded-3xl p-10 max-w-2xl w-full shadow-2xl backdrop-blur-md relative overflow-hidden animate-fade-in-up">
              <div className="absolute top-0 right-0 w-[150px] h-[150px] bg-amber-500/5 blur-[50px] pointer-events-none" />
              
              {!hasBaselineDoc ? (
                <>
                  <UploadCloud className="w-14 h-14 text-amber-500 mx-auto mb-5 animate-bounce" />
                  <h3 className="font-display text-xl font-extrabold text-text-primary mb-3">
                    Upload Contract Document First
                  </h3>
                  <p className="text-text-muted text-sm leading-relaxed mb-8 max-w-md mx-auto">
                    Before AI agents can evaluate project risks, please upload an Engagement Letter (EL) or IFA in the Document Cockpit.
                  </p>
                  <Link
                    to={`/projects/${id}/cockpit`}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#FF5A14] hover:bg-[#F56B2F] text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-orange-500/20 active:scale-[0.98]"
                  >
                    <UploadCloud className="w-4 h-4" />
                    Upload Document <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </>
              ) : project?.monitoring_status === "DRAFT" ? (
                <>
                  <AlertTriangle className="w-14 h-14 text-amber-500 mx-auto mb-5 animate-bounce" />
                  <h3 className="font-display text-xl font-extrabold text-text-primary mb-3">
                    Extract Project Baseline First
                  </h3>
                  <p className="text-text-muted text-sm leading-relaxed mb-8 max-w-md mx-auto">
                    Contract documents are uploaded. Please extract and approve the baseline before AI agents can analyze status updates for risks.
                  </p>
                  <Link
                    to={`/projects/${id}/baseline`}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-amber-500/20 active:scale-[0.98]"
                  >
                    Go to Baseline Review <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </>
              ) : (
                <>
                  <ScrollText className="w-14 h-14 text-purple-400 mx-auto mb-5 animate-pulse" />
                  <h3 className="font-display text-xl font-extrabold text-text-primary mb-3">
                    Baseline Awaiting Approval
                  </h3>
                  <p className="text-text-muted text-sm leading-relaxed mb-8 max-w-md mx-auto">
                    The draft scope baseline has been extracted. Approve the baseline in Baseline Review to activate risk tracking.
                  </p>
                  <Link
                    to={`/projects/${id}/baseline`}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-400 hover:to-indigo-500 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-purple-500/20 active:scale-[0.98]"
                  >
                    Review & Approve Baseline <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </>
              )}
            </div>
          </div>
        ) : isCurrentProjectEvaluating ? (
          <div className="flex-1 p-6 md:p-10 relative z-10">{renderProgressTimeline()}</div>
        ) : items.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8 relative z-10">
            <div className="text-center py-24 bg-gradient-to-br from-bg-card to-bg-base border border-border-subtle rounded-3xl shadow-2xl backdrop-blur-md max-w-xl w-full animate-fade-in-up">
              <div className="w-16 h-16 bg-bg-hover/40 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-border-strong/30 shadow-inner">
                <ShieldAlert className="w-8 h-8 text-text-muted" />
              </div>
              <h3 className="font-display text-lg font-bold text-text-primary mb-2">
                No Risk Items Found
              </h3>
              <p className="text-text-muted text-xs max-w-sm mx-auto leading-relaxed">
                No risk or audit findings have been recorded. Choose "Analyze
                Status Document" above to start evaluation.
              </p>
            </div>
          </div>
        ) : (
          /* ── SPLIT LAYOUT ── */
          <div
            className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0 lg:h-[calc(100vh-140px)] lg:max-h-[calc(100vh-140px)]"
          >
            {/* ════ LEFT PANEL: Risk List + Tabs ════ */}
            <div className="flex flex-col border-b lg:border-b-0 lg:border-r border-border-subtle overflow-hidden w-full lg:w-[420px] lg:min-w-[340px] lg:max-w-[480px] h-[480px] lg:h-full max-h-[60vh] lg:max-h-full shrink-0 min-h-0">
              {/* HITL Scope Addition Review Gate */}
              {pendingCheckpoints.length > 0 && (
                <div className="mx-4 mt-4 p-3.5 bg-gradient-to-r from-amber-500/15 to-orange-500/10 border-2 border-amber-500/40 rounded-xl flex-shrink-0 shadow-lg shadow-amber-500/5 animate-fadeIn">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />
                      <span className="text-[10px] font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                        Pending Review Gate ({pendingCheckpoints.length})
                      </span>
                    </div>
                    <span className="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                      Approval Blocker
                    </span>
                  </div>
                  <p className="text-[10px] text-text-muted mb-2.5 leading-relaxed">
                    High-risk scope addition requiring Engagement Manager sign-off before client alert emails are dispatched.
                  </p>
                  <div className="space-y-2 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                    {pendingCheckpoints.map((cp: any) => (
                      <div key={cp.checkpoint_id} className="p-2.5 bg-slate-50 dark:bg-bg-card/90 rounded-lg border border-amber-500/20">
                        <div className="flex items-start justify-between gap-1.5 mb-1">
                          <p className="text-[11px] font-bold text-text-primary leading-tight">
                            {cp.item_name}
                          </p>
                          <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-rose-500/10 text-rose-500 border border-rose-500/20 shrink-0 font-bold">
                            Score: {cp.risk_score}
                          </span>
                        </div>
                        <p className="text-[10px] text-text-muted line-clamp-2 leading-relaxed mb-2">
                          {cp.reasoning}
                        </p>
                        <div className="flex items-center gap-2 pt-1.5 border-t border-border-subtle/40">
                          <button
                            onClick={() => handleHitlDecision(cp.checkpoint_id, "APPROVED")}
                            disabled={isProcessingHitl === cp.checkpoint_id}
                            className="flex-1 py-1 px-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white rounded text-[10px] font-bold transition-all text-center cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 shadow-sm"
                          >
                            {isProcessingHitl === cp.checkpoint_id ? (
                              <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            )}
                            <span>Approve Alert</span>
                          </button>
                          <button
                            onClick={() => handleHitlDecision(cp.checkpoint_id, "REJECTED")}
                            disabled={isProcessingHitl === cp.checkpoint_id}
                            className="flex-1 py-1 px-2 bg-slate-200 hover:bg-slate-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-300 rounded text-[10px] font-bold transition-all text-center cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1"
                          >
                            <X className="w-2.5 h-2.5" />
                            <span>Reject & Suppress</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Priority Banner */}
              {activeTopPriority && (
                <div className="mx-4 mt-4 p-3 bg-gradient-to-r from-cyan-50 to-blue-50 dark:from-cyan-950/50 dark:to-blue-900/30 border border-cyan-200 dark:border-cyan-500/25 rounded-xl flex-shrink-0 relative overflow-hidden group">
                  <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/0 via-cyan-500/5 to-cyan-500/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                  <div className="flex items-center justify-between mb-1.5 relative z-10">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                      <span className="text-[9px] font-black text-cyan-700 dark:text-cyan-400 uppercase tracking-widest">
                        AI Top Priority
                      </span>
                    </div>
                    {activeTopPriority.item && (
                      <button
                        onClick={() => {
                          setActiveTab("ACTIVE");
                          setSelectedItem(activeTopPriority.item);
                        }}
                        className="px-2 py-0.5 bg-cyan-500/10 hover:bg-cyan-500/25 border border-cyan-500/20 hover:border-cyan-500/40 text-cyan-700 dark:text-cyan-300 rounded text-[9px] font-bold transition-all cursor-pointer shadow-[0_0_10px_rgba(6,182,212,0.1)] hover:shadow-[0_0_15px_rgba(6,182,212,0.2)]"
                      >
                        View Details
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-text-primary truncate relative z-10">
                    {activeTopPriority.activity}
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5 line-clamp-2 leading-relaxed relative z-10">
                    {activeTopPriority.reason}
                  </p>
                </div>
              )}

              {/* Stats Bar */}
              <div className="flex gap-px mx-4 mt-3 flex-shrink-0">
                <div className="flex-1 p-2.5 bg-bg-card/60 border border-border-subtle rounded-l-xl text-center">
                  <p className="text-lg font-black text-rose-500 dark:text-rose-400">
                    {activeItems.length}
                  </p>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                    Active
                  </p>
                </div>
                <div className="flex-1 p-2.5 bg-bg-card/60 border border-border-subtle text-center">
                  <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                    {resolvedItems.length}
                  </p>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                    Resolved
                  </p>
                </div>
                <div className="flex-1 p-2.5 bg-bg-card/60 border border-border-subtle rounded-r-xl text-center">
                  <p className="text-lg font-black text-text-secondary">
                    {items.length}
                  </p>
                  <p className="text-[8px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-wider">
                    Total
                  </p>
                </div>
              </div>

              {/* Tab Control */}
              <div className="px-4 pt-3 pb-2 flex-shrink-0 space-y-3">
                <div className="relative flex p-1 bg-bg-card/60 backdrop-blur-md border border-border-subtle rounded-xl shadow-lg">
                  <div
                    className="absolute top-1 bottom-1 rounded-lg bg-gradient-to-r from-cyan-600/25 to-blue-600/25 border border-cyan-500/25 shadow-lg shadow-cyan-500/5 transition-all duration-300 ease-out"
                    style={{
                      width: "calc(50% - 4px)",
                      left: activeTab === "ACTIVE" ? "4px" : "calc(50%)",
                    }}
                  />
                  <button
                    onClick={() => setActiveTab("ACTIVE")}
                    className={`relative z-10 flex-1 flex items-center justify-center gap-2 py-2 text-[10px] font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer ${activeTab === "ACTIVE" ? "text-text-primary" : "text-text-muted hover:text-text-secondary"}`}
                  >
                    <ShieldAlert className="w-3 h-3" />
                    Execution Queue
                    <span
                      className={`px-1.5 py-0.5 text-[9px] rounded border font-black font-mono transition-all duration-300 ${activeTab === "ACTIVE" ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-bg-hover/40 text-text-muted border-border-strong/30"}`}
                    >
                      {activeItems.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab("RESOLVED")}
                    className={`relative z-10 flex-1 flex items-center justify-center gap-2 py-2 text-[10px] font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer ${activeTab === "RESOLVED" ? "text-text-primary" : "text-text-muted hover:text-text-secondary"}`}
                  >
                    <CheckCheck className="w-3 h-3" />
                    Resolved
                    <span
                      className={`px-1.5 py-0.5 text-[9px] rounded border font-black font-mono transition-all duration-300 ${activeTab === "RESOLVED" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" : "bg-bg-hover/40 text-text-muted border-border-strong/30"}`}
                    >
                      {resolvedItems.length}
                    </span>
                  </button>
                </div>

                {/* Inline Bulk Actions (Top) */}
                {selectedItemIds.length > 0 && (
                  <div className="bg-cyan-950/20 border border-cyan-500/20 rounded-xl p-2.5 flex items-center justify-between gap-2 animate-fade-in-up">
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded bg-cyan-500/10 flex items-center justify-center shrink-0">
                        <span className="text-[10px] text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 font-bold font-mono">
                          {selectedItemIds.length}
                        </span>
                      </div>
                      <span className="text-[10px] text-text-secondary font-bold">
                        selected
                      </span>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => setSelectedItemIds([])}
                        className="px-2 py-1 text-[9px] font-bold text-text-muted hover:text-text-primary border border-border-subtle hover:border-border-strong rounded-lg cursor-pointer transition-colors"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() =>
                          handleExportBatch(
                            activeItems.filter((i) =>
                              selectedItemIds.includes(i.id),
                            ),
                            "pdf",
                            "Selected Risks",
                          )
                        }
                        className="px-2 py-1 text-[9px] font-bold text-text-primary bg-cyan-600 hover:bg-cyan-500 rounded-lg cursor-pointer shadow-md shadow-cyan-500/10 transition-colors"
                      >
                        PDF
                      </button>
                      <button
                        onClick={() =>
                          handleExportBatch(
                            activeItems.filter((i) =>
                              selectedItemIds.includes(i.id),
                            ),
                            "docx",
                            "Selected Risks",
                          )
                        }
                        className="px-2 py-1 text-[9px] font-bold text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/10 rounded-lg cursor-pointer transition-colors"
                      >
                        Word
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Risk Cards List */}
              <div className="flex-1 overflow-y-auto custom-scrollbar px-4 pr-3 pb-4 space-y-2 min-h-0">
                {currentTabItems.length === 0 ? (
                  <div className="text-center py-16 flex flex-col items-center">
                    <div className="w-12 h-12 bg-bg-hover/30 rounded-full flex items-center justify-center mb-4 border border-border-strong/30">
                      <CheckCheck className="w-5 h-5 text-emerald-500" />
                    </div>
                    <h3 className="font-display text-sm font-bold text-slate-800 dark:text-white mb-1">
                      No {activeTab === "ACTIVE" ? "Active" : "Resolved"} Risks
                    </h3>
                    <p className="text-slate-500 dark:text-gray-400 text-[10px] max-w-[200px] mx-auto leading-relaxed">
                      {activeTab === "ACTIVE"
                        ? "All identified risks have been resolved."
                        : "No resolved risks yet."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {currentTabItems.map((item: any, index: number) => {
                      const level = item.risk_level || "LOW";
                      const levelStyle =
                        riskLevelConfig[level] || riskLevelConfig.LOW;
                      const isSelected = selectedItem?.id === item.id;
                      
                      const { narratives } = extractPmoNarratives(item.reasoning);

                      const borderColor = isSelected
                        ? "border-cyan-500/50 shadow-md shadow-cyan-500/10"
                        : item.status === "RESOLVED"
                          ? "border-emerald-500/30 dark:border-emerald-500/15"
                          : level === "CRITICAL"
                            ? "border-red-500/30 dark:border-red-500/25"
                            : level === "HIGH"
                              ? "border-orange-500/30 dark:border-orange-500/20"
                              : level === "MEDIUM"
                                ? "border-yellow-500/30 dark:border-yellow-500/15"
                                : "border-slate-200 dark:border-white/[0.05]";

                      const impactText =
                        narratives.business_impact?.immediate ||
                        narratives.why_important ||
                        narratives.gap_analysis ||
                        item.impact ||
                        "Unknown Impact";
                      const ownerText =
                        item.dependency_owner ||
                        item.owner ||
                        narratives.owner ||
                        (item.risk_category?.includes("CUSTOMER") ? "Customer" : "Internal");
                      const waitingForText = item.dependency_names || "None";
                      const priorityScore = item.execution_priority_score || item.risk_score || 0;
                      const severityScore = item.risk_score || 0;

                      return (
                        <div
                          key={item.id}
                          onClick={() => setSelectedItem(item)}
                          className={`group rounded-xl border cursor-pointer transition-all duration-200 overflow-hidden ${borderColor} ${isSelected ? "bg-cyan-50/80 dark:bg-gradient-to-br dark:from-cyan-950/30 dark:to-gray-900/80 shadow-md" : "bg-white hover:bg-slate-50 dark:bg-gradient-to-br dark:from-gray-900/60 dark:to-gray-950/80 dark:hover:border-gray-600/50 dark:hover:bg-gray-900/80 shadow-sm"}`}
                          style={{ animationDelay: `${index * 40}ms` }}
                        >
                          <div className={`px-4 py-3 border-b ${isSelected ? "border-cyan-500/20" : "border-slate-100 dark:border-white/[0.04]"}`}>
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h3 className={`text-[12px] font-bold leading-snug flex items-center gap-2 transition-colors ${isSelected ? "text-slate-900 dark:text-white" : "text-slate-700 group-hover:text-slate-950 dark:text-gray-200 dark:group-hover:text-white"}`}>
                                <span className={`w-2 h-2 rounded-full shrink-0 ${levelStyle.dot}`} />
                                #{index + 1} {item.title || item.name || `Item #${item.id}`}
                              </h3>
                              {item.status === "RESOLVED" ? (
                                <span className="text-[9px] font-black px-1.5 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 rounded uppercase">
                                  ✓ Done
                                </span>
                              ) : (item.risk_status === "PENDING_CONFIRMATION" || narratives.pending_suggestion) ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[8.5px] font-black px-1.5 py-0.5 bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 rounded uppercase flex items-center gap-1">
                                    <Sparkles className="w-2.5 h-2.5" /> Suggestion
                                  </span>
                                  <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border ${priorityScore >= 70 ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" : priorityScore >= 40 ? "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20" : "bg-yellow-500/10 text-amber-700 dark:text-yellow-400 border-yellow-500/20"}`}>
                                    {priorityScore}
                                  </span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className={`text-[9px] font-mono font-black px-1.5 py-0.5 rounded border ${priorityScore >= 70 ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20" : priorityScore >= 40 ? "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20" : "bg-yellow-500/10 text-amber-700 dark:text-yellow-400 border-yellow-500/20"}`}>
                                    {priorityScore}
                                  </span>
                                </div>
                              )}
                            </div>
                            
                            <div className="grid grid-cols-2 gap-y-1.5 gap-x-2 mt-3">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase tracking-widest w-16 shrink-0">Status</span>
                                <span className={`text-[10px] font-semibold ${item.status === "BLOCKED" ? "text-rose-600 dark:text-rose-400" : item.status === "IN_PROGRESS" ? "text-cyan-700 dark:text-cyan-400" : "text-slate-700 dark:text-gray-300"}`}>{item.status.replace(/_/g, " ")}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase tracking-widest w-12 shrink-0">Owner</span>
                                <span className={`text-[10px] font-semibold ${ownerText === "Customer" ? "text-amber-700 dark:text-amber-400" : ownerText === "Vendor" ? "text-purple-700 dark:text-purple-400" : "text-slate-700 dark:text-gray-300"}`}>{ownerText}</span>
                              </div>
                              
                              <div className="flex items-center gap-1.5 col-span-2">
                                <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase tracking-widest w-16 shrink-0">Impact</span>
                                <span className="text-[10px] text-slate-700 dark:text-gray-300 font-medium truncate">{impactText}</span>
                              </div>
                              
                              {waitingForText !== "None" && (
                                <div className="flex items-center gap-1.5 col-span-2">
                                  <span className="text-[9px] text-slate-400 dark:text-gray-500 uppercase tracking-widest w-16 shrink-0">Waiting For</span>
                                  <span className="text-[10px] text-amber-700 dark:text-amber-400/90 font-medium truncate">{waitingForText}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ════ RIGHT PANEL: Audit Trail & Full Detail ════ */}
            <div className="flex-1 overflow-hidden flex flex-col min-h-0 h-full">
              {selectedItem ? (
                <div className="h-full flex flex-col min-h-0">
                  {/* Right Panel Header */}
                  <div className="px-5 py-3.5 border-b border-border-subtle bg-bg-base flex-shrink-0 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                        <History className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-700 dark:text-cyan-400" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-cyan-600 dark:text-cyan-700 dark:text-cyan-400 uppercase tracking-widest">
                          Full Audit Trail & Details
                        </p>
                        <p className="text-[9px] text-slate-400 dark:text-gray-600">
                          Risk #{selectedItem.id} · Complete history with
                          timestamps
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Top Action Button */}
                      {selectedItem.status === "RESOLVED" ? (
                        <button
                          onClick={() => openReactivateModal(selectedItem.id)}
                          disabled={
                            isReactivating ||
                            project?.monitoring_status === "CLOSED"
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-300 hover:border-slate-400 text-slate-700 hover:text-slate-900 dark:bg-gray-900 dark:border-gray-700 dark:hover:border-gray-600 dark:text-gray-300 dark:hover:text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isReactivating ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          Reactivate
                        </button>
                      ) : (selectedItem.risk_status === "PENDING_CONFIRMATION" || extractPmoNarratives(selectedItem.reasoning).narratives.pending_suggestion) ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleConfirmSuggestion(selectedItem.id)}
                            disabled={isConfirmingSuggestion || isDismissingSuggestion || project?.monitoring_status === "CLOSED"}
                            className="flex items-center gap-1 px-2.5 py-1.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/10 active:scale-[0.98] disabled:opacity-50"
                          >
                            {isConfirmingSuggestion ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            Confirm
                          </button>
                          <button
                            onClick={() => handleDismissSuggestion(selectedItem.id)}
                            disabled={isConfirmingSuggestion || isDismissingSuggestion || project?.monitoring_status === "CLOSED"}
                            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 rounded-lg text-[10px] font-bold transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50"
                          >
                            {isDismissingSuggestion ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <X className="w-3 h-3" />
                            )}
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => openResolveModal(selectedItem.id)}
                          disabled={project?.monitoring_status === "CLOSED"}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500 text-white rounded-lg text-[10px] font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/10 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:from-emerald-900 disabled:to-green-900 disabled:text-gray-400"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Resolved
                        </button>
                      )}

                      <div className="w-px h-6 bg-bg-hover mx-1 hidden sm:block"></div>

                      <button
                        onClick={() => handleExportSingle(selectedItem, "pdf")}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-card border border-border-strong hover:border-border-strong text-text-muted hover:text-text-primary rounded-lg text-[9px] font-bold transition-all cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> PDF
                      </button>
                      <button
                        onClick={() => handleExportSingle(selectedItem, "docx")}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-bg-card border border-border-strong hover:border-border-strong text-text-muted hover:text-text-primary rounded-lg text-[9px] font-bold transition-all cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Word
                      </button>
                    </div>
                  </div>

                  {/* Audit Trail Content */}
                  <div className="flex-1 overflow-hidden">
                    <AuditTrailPanel item={selectedItem} />
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-slate-100 border border-slate-200 dark:bg-bg-card/60 dark:border-white/[0.06] rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <ScrollText className="w-7 h-7 text-slate-400 dark:text-gray-600" />
                    </div>
                    <p className="text-sm font-bold text-text-muted mb-1">
                      Select a Risk
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-gray-600 max-w-[200px] mx-auto leading-relaxed">
                      Click any risk item on the left to view full audit trail
                      and details here.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Resolve Modal */}
      {resolveModalState.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-bg-panel border border-border-strong/60 rounded-2xl p-6 w-full max-w-lg shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-text-primary">
                  Resolve Risk Item
                </h2>
                <p className="text-text-muted text-[10px]">
                  This will be recorded in the full audit trail with timestamp.
                </p>
              </div>
            </div>
            <p className="text-text-muted text-xs mb-4 leading-relaxed">
              Provide official notes detailing how this risk is being handled.
              This note will be permanently recorded.
            </p>
            <textarea
              className="w-full bg-bg-card border border-border-strong rounded-xl p-4 text-text-primary focus:outline-none focus:ring-2 focus:ring-[#00e5ff]/50 transition-all resize-none mb-5 text-sm"
              rows={4}
              placeholder="e.g. Discussed with client. Added as Change Request #102..."
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() =>
                  setResolveModalState({ isOpen: false, itemId: null })
                }
                className="px-5 py-2.5 rounded-xl font-medium text-text-secondary hover:bg-bg-hover transition-colors text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={submitResolve}
                disabled={!resolutionText.trim() || isResolving}
                className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors cursor-pointer ${!resolutionText.trim() || isResolving ? "bg-emerald-900/30 text-emerald-700 cursor-not-allowed" : "bg-gradient-to-r from-emerald-500 to-green-500 text-white hover:from-emerald-400 hover:to-green-400"}`}
              >
                {isResolving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                Confirm Resolution
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reactivate Modal */}
      {reactivateModalState.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-bg-panel border border-border-strong/60 rounded-2xl p-6 w-full max-w-sm shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                <RotateCcw className="w-4 h-4 text-amber-500 dark:text-amber-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-text-primary">
                  Reactivate Risk
                </h2>
              </div>
            </div>
            <p className="text-text-muted text-xs mb-6 leading-relaxed">
              Are you sure you want to reactivate this risk? It will be moved
              back to the Active Risks tab.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() =>
                  setReactivateModalState({ isOpen: false, itemId: null })
                }
                className="px-5 py-2.5 rounded-xl font-medium text-text-secondary hover:bg-bg-hover transition-colors text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmReactivate}
                disabled={isReactivating}
                className={`flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors cursor-pointer ${isReactivating ? "bg-amber-900/30 text-amber-700 cursor-not-allowed" : "bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 shadow-md shadow-amber-500/10"}`}
              >
                {isReactivating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : null}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Process Status Document Modal */}
      {showProcessModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-bg-panel border border-border-strong/60 rounded-2xl p-6 w-full max-w-md shadow-2xl animate-fade-in-up">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-blue-500 dark:text-blue-400" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-text-primary">
                  Process Status Document
                </h2>
                <p className="text-text-muted text-[10px]">
                  Select a document for AI risk evaluation.
                </p>
              </div>
            </div>
            <p className="text-text-muted text-xs mb-6 leading-relaxed">
              Select a processed document (excluding EL & IFA) to analyze for
              risk and audit items.
            </p>

            {loadingDocs ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-7 w-7 animate-spin text-[#00e5ff]" />
                <span className="ml-3 text-text-muted text-sm">
                  Loading documents...
                </span>
              </div>
            ) : eligibleDocs.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-text-muted mb-2 text-sm">
                  No eligible documents found.
                </p>
                <p className="text-text-muted text-xs">
                  Please upload and process a Status Report, MOM, or other
                  document first.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <label className="block text-text-muted mb-2 text-xs font-semibold">
                  Select Document
                </label>
                <select
                  value={selectedDocId}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  disabled={processing}
                  className="w-full bg-bg-card border border-border-strong rounded-xl p-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-[#00e5ff]/50 disabled:opacity-50 text-sm"
                >
                  {eligibleDocs.map((doc) => (
                    <option key={doc.id} value={String(doc.id)}>
                      {doc.document_name} ({doc.document_type})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Processing Duration Notice */}
            <div className="mt-5 p-3 bg-cyan-950/20 border border-cyan-500/20 rounded-xl text-text-muted text-[11px] leading-relaxed flex items-start gap-2.5">
              <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Evaluation duration may take from a few seconds to a few minutes depending on document size, token volume, internet speed, and LLM model response latency.
              </span>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowProcessModal(false);
                  setSelectedDocId("");
                }}
                disabled={processing}
                className={`px-4 py-2 rounded-xl font-medium text-text-secondary hover:bg-bg-hover transition-colors text-sm cursor-pointer ${processing ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmProcess}
                disabled={
                  processing || !selectedDocId || eligibleDocs.length === 0
                }
                className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors ${processing || !selectedDocId || eligibleDocs.length === 0 ? "bg-blue-900/30 text-blue-700 cursor-not-allowed" : "bg-gradient-to-r from-blue-500 to-cyan-500 text-white hover:from-blue-400 hover:to-cyan-400"}`}
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Processing...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Process Document
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Notification Popup */}
      {notification && (
        <div className="fixed top-6 right-6 z-50 animate-fade-in-up">
          <div
            className={`px-5 py-4 rounded-xl shadow-2xl border backdrop-blur-sm max-w-sm ${
              notification.type === "success"
                ? "bg-green-900/80 border-green-500/50 text-green-200"
                : notification.type === "error"
                  ? "bg-red-900/80 border-red-500/50 text-red-200"
                  : "bg-blue-900/80 border-blue-500/50 text-blue-200"
            }`}
          >
            <div className="flex items-start gap-3">
              <p className="text-sm font-medium flex-1">
                {notification.message}
              </p>
              <button
                onClick={() => setNotification(null)}
                className="text-text-primary/60 hover:text-text-primary cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
