import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate, Link } from "react-router-dom";
import apiClient from "../api/apiClient";
import { API_ENDPOINTS } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { Loader } from "../components/Loader";
import { useDocumentProgress } from "../context/DocumentProgressContext";
import { BaselineModals } from "../components/baseline/BaselineModals";
import { BaselineTimeline } from "../components/baseline/BaselineTimeline";
import { BaselineScopeItems } from "../components/baseline/BaselineScopeItems";
import { BaselineCommitments } from "../components/baseline/BaselineCommitments";
import { Step10AnalysisView } from "../components/baseline/Step10AnalysisView";
import { TimelineConflictResolver } from "../components/baseline/TimelineConflictResolver";

import { formatDate } from "../utils";
import {
  Layers,
  Loader2,
  CheckCircle2,
  CheckCheck,
  Clock,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Trash2,
  X,
  AlertTriangle,
  ShieldAlert,
  AlertCircle,
  Circle,
  Calendar,
  MapPin,
  Sparkles,
  Repeat,
  RefreshCw,
  Zap,
  ScanSearch,
  Info,
  Square,
  UploadCloud,
} from "lucide-react";
import { BASELINE_STEPS as baselineSteps, mapStageToBaselineStepIndex } from "../constants/pipelineSteps";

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

export const BaselineReviewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const {
    isEvaluating,
    evaluationProgress,
    elapsedTime,
    startPolling,
    activeProjectId,
    checkActiveProgress,
    resetProgress,
    cancelProgress,
    activeDocId,
  } = useDocumentProgress();
  const [baseline, setBaseline] = useState<any>(null);
  const [finalArtifact, setFinalArtifact] = useState<any>(null);
  const [project, setProject] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [versions, setVersions] = useState<any[]>([]);
  const [expandedVersions, setExpandedVersions] = useState<
    Record<number, boolean>
  >({});

  const hasAnyBaselineDocUploaded = documents.some(
    (d) => d.document_type === "EL" || d.document_type === "IFA",
  );

  const isCurrentBaselineExtracting =
    (isEvaluating ||
      evaluationProgress?.status === "running" ||
      evaluationProgress?.status === "pending") &&
    Number(activeProjectId) === Number(id) &&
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

  useEffect(() => {
    if (id) {
      checkActiveProgress(Number(id));
    }
  }, [id]);

  // Auto-refresh baseline data when background extraction completes
  useEffect(() => {
    if (
      evaluationProgress &&
      evaluationProgress.status === "completed" &&
      (evaluationProgress.document_type === "EL" ||
        evaluationProgress.document_type === "IFA" ||
        evaluationProgress.document_type?.toUpperCase() === "EL" ||
        evaluationProgress.document_type?.toUpperCase() === "IFA" ||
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
        ].includes(evaluationProgress.currentStage || "")) &&
      Number(activeProjectId) === Number(id)
    ) {
      const refreshBaseline = async () => {
        try {
          const [baselineRes, versionsRes, docsRes, finalRes] = await Promise.all([
            apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)).catch(() => ({ data: { success: false } })),
            apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)).catch(() => ({ data: { success: false } })),
            apiClient.get(API_ENDPOINTS.DOCUMENTS.LIST(id!)).catch(() => ({ data: { success: false } })),
            apiClient.get(API_ENDPOINTS.BASELINE.FINAL_BASELINE(id!)).catch(() => ({ data: { success: false } })),
          ]);
          if (baselineRes.data?.success) {
            setBaseline(baselineRes.data.data);
          }
          if (versionsRes.data?.success) {
            setVersions(versionsRes.data.data);
          }
          if (docsRes.data?.success) {
            setDocuments(docsRes.data.data || []);
          }
          if (finalRes.data?.success && finalRes.data?.data) {
            setFinalArtifact(finalRes.data.data);
          }
          setBaselineMainView("SCOPE_TIMELINE");
          showNotification("Baseline data updated!", "success");
        } catch (err) {
          console.error("Failed to refresh baseline:", err);
        }
      };
      refreshBaseline();
    }
  }, [evaluationProgress?.status]);

  const fetchData = useCallback(async () => {
    try {
      const [baselineRes, projectRes, versionsRes, docsRes, finalRes] = await Promise.all([
        apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)).catch(() => ({ data: { success: false } })),
        apiClient.get(API_ENDPOINTS.PROJECTS.DETAIL(id!)).catch(() => ({ data: { success: false } })),
        apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)).catch(() => ({ data: { success: false } })),
        apiClient.get(API_ENDPOINTS.DOCUMENTS.LIST(id!)).catch(() => ({ data: { success: false } })),
        apiClient.get(API_ENDPOINTS.BASELINE.FINAL_BASELINE(id!)).catch(() => ({ data: { success: false } })),
      ]);
      if (baselineRes.data?.success) {
        setBaseline(baselineRes.data.data);
      }
      if (projectRes.data?.success) {
        setProject(projectRes.data.data);
      }
      if (versionsRes.data?.success) {
        setVersions(versionsRes.data.data);
      }
      if (docsRes.data?.success) {
        setDocuments(docsRes.data.data || []);
      }
      if (finalRes.data?.success && finalRes.data?.data) {
        setFinalArtifact(finalRes.data.data);
      }
    } catch (error) {
      console.error(
        "Failed to fetch baseline, project details, or versions history",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  const timelineContainerRef = useRef<HTMLDivElement>(null);

  const [notification, setNotification] = useState<{
    message: string;
    type: "info" | "error" | "success";
  } | null>(null);
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => {
        setNotification(null);
      }, 15000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  const showNotification = (
    message: string,
    type: "info" | "error" | "success" = "info",
  ) => {
    setNotification({ message, type });
  };

  const [baselineMainView, setBaselineMainView] = useState<
    "SCOPE_TIMELINE" | "SCHEDULE_CAPACITY" | "DEPENDENCIES_RISKS"
  >("SCOPE_TIMELINE");
  const [selectedDeliverableId, setSelectedDeliverableId] = useState<
    number | string | null
  >(null);
  const hasAutoSelectedDeliverableRef = useRef(false);

  useEffect(() => {
    hasAutoSelectedDeliverableRef.current = false;
    setSelectedDeliverableId(null);
  }, [id]);

  const milestoneMap = React.useMemo(() => {
    const map = new Map();
    (baseline?.milestones || []).forEach((m: any) => {
      map.set(m.id.toString(), m);
      if (m.name) map.set(m.name.toLowerCase(), m);
    });
    return map;
  }, [baseline]);

  const getMilestoneData = (itemName: string, milestoneName: string) => {
    if (milestoneName) {
      const m = milestoneMap.get(milestoneName.toLowerCase());
      if (m) return m;
    }
    if (itemName) {
      const m = milestoneMap.get(itemName.toLowerCase());
      if (m) return m;
    }
    return null;
  };

  // Reconciled register classification: work items (70), out of scope (55), pending review (3)
  const workItems = useMemo(() => {
    if (baseline?.work_items && baseline.work_items.length > 0) {
      return baseline.work_items;
    }
    if (finalArtifact?.work_items && finalArtifact.work_items.length > 0) {
      return finalArtifact.work_items;
    }
    return (baseline?.scope_items || []).filter(
      (item: any) =>
        item.scope_type === "IN_SCOPE" &&
        item.category !== "MILESTONE" &&
        item.category !== "GOVERNANCE" &&
        (item.estimated_deadline != null || item.deadline != null || item.work_item_eligible === true || item.parsed_plan_assumptions?.work_item_eligible === true)
    );
  }, [baseline, finalArtifact]);

  const inScopeItems = workItems;

  const outOfScopeItems = useMemo(() => {
    if (baseline?.out_of_scope_records && baseline.out_of_scope_records.length > 0) {
      return baseline.out_of_scope_records;
    }
    if (finalArtifact?.out_of_scope_records && finalArtifact.out_of_scope_records.length > 0) {
      return finalArtifact.out_of_scope_records;
    }
    return (baseline?.scope_items || []).filter(
      (item: any) => item.scope_type === "OUT_OF_SCOPE"
    );
  }, [baseline, finalArtifact]);

  const pendingReviewItems = useMemo(() => {
    if (baseline?.pending_review_records && baseline.pending_review_records.length > 0) {
      return baseline.pending_review_records;
    }
    if (finalArtifact?.pending_review_records && finalArtifact.pending_review_records.length > 0) {
      return finalArtifact.pending_review_records;
    }
    return (baseline?.scope_items || []).filter(
      (item: any) => item.scope_type === "UNCERTAIN"
    );
  }, [baseline, finalArtifact]);

  const contextualRecords = useMemo(() => {
    return baseline?.contextual_records || finalArtifact?.contextual_records || [];
  }, [baseline, finalArtifact]);

  const governanceObligations = useMemo(() => {
    return baseline?.governance_obligations || finalArtifact?.governance_obligations || [];
  }, [baseline, finalArtifact]);

  const hasDbBaseline = !!(
    baseline &&
    (workItems.length > 0 ||
      outOfScopeItems.length > 0 ||
      pendingReviewItems.length > 0 ||
      (baseline.milestones && baseline.milestones.length > 0) ||
      (baseline.scope_items && baseline.scope_items.length > 0) ||
      (baseline.all_records && baseline.all_records.length > 0) ||
      // Also count contextual and governance records as evidence of an extracted baseline
      (baseline.contextual_records && baseline.contextual_records.length > 0) ||
      (baseline.governance_obligations && baseline.governance_obligations.length > 0))
  );

  const hasArtifactBaseline = !!(
    finalArtifact &&
    (finalArtifact.artifact_status === "READY" ||
      (finalArtifact.summary && (finalArtifact.summary.canonical_candidates > 0 || finalArtifact.summary.total_canonical_candidates > 0)) ||
      (finalArtifact.work_items && finalArtifact.work_items.length > 0) ||
      (finalArtifact.scope_items && finalArtifact.scope_items.length > 0))
  );

  const isBaselineExtracted = hasDbBaseline || hasArtifactBaseline;

  // ── HITL state: detect timeline contradiction that blocks approval ──
  const hitlConflict = baseline?.hitl_conflict ?? finalArtifact?.hitl_conflict ?? null;
  const requiresHitl = !!(
    hitlConflict &&
    hitlConflict.has_contradiction === true &&
    !hitlConflict.resolution // cleared once manager resolves
  );
  const isHitlBlocked = requiresHitl; // alias for clarity in JSX

  // Compute timelineItems early so handlers can reference it
  // Recurring parent items expand their occurrences; each occurrence becomes
  // its own timeline node tagged with _is_occurrence=true and _parent_item.
  const timelineItems = React.useMemo(() => {
    const result: any[] = [];
    const allItems: any[] = (baseline?.work_items && baseline.work_items.length > 0)
      ? baseline.work_items
      : (finalArtifact?.work_items && finalArtifact.work_items.length > 0)
        ? finalArtifact.work_items
        : (baseline?.scope_items || []);
    for (const item of allItems) {
      const isRecurringParent = item.is_recurring && !item.parent_scope_item_id;
      const occurrences: any[] = item.recurring_occurrences || [];
      const itemDeadline = item.deadline || item.estimated_deadline || item.predicted_deadline;
      if (isRecurringParent && occurrences.length > 0) {
        // Push each occurrence as its own timeline node
        for (const occ of occurrences) {
          result.push({
            ...occ,
            deadline: occ.deadline || occ.estimated_deadline || itemDeadline,
            _is_occurrence: true,
            _parent_item: item,
          });
        }
        if (itemDeadline || item.milestone) {
          result.push({ ...item, deadline: itemDeadline, _is_occurrence: false, _parent_item: null });
        }
      } else if (itemDeadline || item.milestone) {
        result.push({ ...item, deadline: itemDeadline, _is_occurrence: false, _parent_item: null });
      }
    }
    return result.sort((a: any, b: any) => {
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });
  }, [baseline, finalArtifact]);

  // Recurring groups for summary badge
  const recurringGroups = React.useMemo(() => {
    return (baseline?.scope_items || []).filter(
      (item: any) => item.is_recurring && !item.parent_scope_item_id,
    );
  }, [baseline]);

  useEffect(() => {
    if (
      !hasAutoSelectedDeliverableRef.current &&
      timelineItems.length > 0 &&
      selectedDeliverableId === null
    ) {
      hasAutoSelectedDeliverableRef.current = true;
      setSelectedDeliverableId(timelineItems[0].id ?? timelineItems[0].candidate_id ?? 0);
    }
  }, [timelineItems, selectedDeliverableId]);

  useEffect(() => {
    if (selectedDeliverableId && timelineContainerRef.current) {
      const activeNode =
        timelineContainerRef.current.querySelector(`[data-active="true"]`);
      if (activeNode) {
        activeNode.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
          inline: "center",
        });
      }
    }
  }, [selectedDeliverableId]);

  // Handle URL query parameters for automated follow-up actions
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const selectedIdStr = params.get("selected");
    const action = params.get("action");

    if (selectedIdStr && timelineItems.length > 0) {
      const selectedId = parseInt(selectedIdStr, 10);
      const exists = timelineItems.some((item: any) => item.id === selectedId);
      if (exists) {
        setSelectedDeliverableId(selectedId);

        // Execute automated status change if requested
        if (action === "completed") {
          handleUpdateCompletionStatus(selectedId, "COMPLETED");
        } else if (action === "pending") {
          handleUpdateCompletionStatus(selectedId, "ACTIVE");
        } else if (action === "reschedule") {
          // Focus the reschedule date picker
          setTimeout(() => {
            const dateInput = document.getElementById("reschedule-date-input");
            if (dateInput) {
              dateInput.scrollIntoView({ behavior: "smooth", block: "center" });
              dateInput.focus();
            }
          }, 500);
        }

        // Clear parameters from URL so they don't re-run on subsequent page reloads
        const newUrl = window.location.pathname;
        window.history.replaceState({}, document.title, newUrl);
      }
    }
  }, [timelineItems]);

  const activeIndex =
    timelineItems.findIndex(
      (d: any, idx: number) => (d.id ?? d.candidate_id ?? idx) === selectedDeliverableId,
    ) ?? -1;

  const handlePrev = () => {
    if (timelineItems.length > 0 && activeIndex > 0) {
      const prev = timelineItems[activeIndex - 1];
      setSelectedDeliverableId(prev.id ?? prev.candidate_id ?? activeIndex - 1);
    }
  };

  const handleNext = () => {
    if (timelineItems.length > 0 && activeIndex < timelineItems.length - 1) {
      const next = timelineItems[activeIndex + 1];
      setSelectedDeliverableId(next.id ?? next.candidate_id ?? activeIndex + 1);
    }
  };

  const getItemVersion = (sourceDocId: number) => {
    if (!sourceDocId || !versions) return null;
    const foundVer = versions.find(
      (v: any) => v.source_document_id === sourceDocId,
    );
    return foundVer ? `v${foundVer.version}` : null;
  };

  const [eligibleDocs, setEligibleDocs] = useState<any[]>([]);
  const [showExtractModal, setShowExtractModal] = useState(false);
  const [extractingDocId, setExtractingDocId] = useState<number | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [completedDocIds, setCompletedDocIds] = useState<number[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);

  const toggleDocSelection = (docId: number) => {
    setSelectedDocIds([docId]);
  };

  const [isApproving, setIsApproving] = useState(false);

  const handleApprove = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsApproving(true);
    try {
      const res = await apiClient.post(API_ENDPOINTS.BASELINE.APPROVE(id!));
      if (res.data.success) {
        showNotification("Baseline Approved!", "success");
        const [baselineRes, projectRes, versionsRes] = await Promise.all([
          apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)),
          apiClient.get(API_ENDPOINTS.PROJECTS.DETAIL(id!)),
          apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)),
        ]);
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
        if (projectRes.data.success) {
          setProject(projectRes.data.data);
        }
        if (versionsRes.data.success) {
          setVersions(versionsRes.data.data);
        }
        // Dispatch event so Sidebar can update without page reload
        window.dispatchEvent(new Event("project-updated"));
      }
    } catch (error: any) {
      showNotification(
        "Approval failed: " + (error.response?.data?.detail || "Server error"),
        "error",
      );
    } finally {
      setIsApproving(false);
    }
  };

  // Manual Scope Item Management States
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemDescription, setNewItemDescription] = useState("");
  const [newItemScopeType, setNewItemScopeType] = useState<
    "IN_SCOPE" | "OUT_OF_SCOPE"
  >("IN_SCOPE");
  const [newItemEvidence, setNewItemEvidence] = useState("");
  const [newItemMilestone, setNewItemMilestone] = useState("");
  const [newItemDeadline, setNewItemDeadline] = useState("");
  const [addingItem, setAddingItem] = useState(false);

  // Deliverable Scheduling / Timeline Management States
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [schedulingItem, setSchedulingItem] = useState<any | null>(null);
  const [scheduleMilestone, setScheduleMilestone] = useState("");
  const [scheduleDeadline, setScheduleDeadline] = useState("");
  const [scheduleDependencies, setScheduleDependencies] = useState<string[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [deletingItemId, setDeletingItemId] = useState<number | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    setAddingItem(true);
    try {
      const payload: any = {
        name: newItemName.trim(),
        description: newItemDescription.trim(),
        scope_type: newItemScopeType,
        evidence_text: newItemEvidence.trim() || "Manually added scope item",
        confidence: 1.0,
      };

      if (newItemScopeType === "IN_SCOPE") {
        if (newItemMilestone.trim()) {
          payload.milestone = newItemMilestone.trim();
        }
        if (newItemDeadline) {
          payload.deadline = newItemDeadline;
          payload.deadline_text = newItemDeadline;
        }
      }

      const res = await apiClient.post(
        API_ENDPOINTS.BASELINE.ITEMS(id!),
        payload,
      );
      if (res.data.success) {
        showNotification("Scope item added successfully!", "success");
        setShowAddItemModal(false);
        setNewItemName("");
        setNewItemDescription("");
        setNewItemScopeType("IN_SCOPE");
        setNewItemEvidence("");
        setNewItemMilestone("");
        setNewItemDeadline("");

        const [baselineRes, versionsRes] = await Promise.all([
          apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)),
          apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)),
        ]);
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
        if (versionsRes.data.success) {
          setVersions(versionsRes.data.data);
        }
      }
    } catch (error: any) {
      showNotification(
        "Failed to add item: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    } finally {
      setAddingItem(false);
    }
  };

  const handleOpenScheduleModal = (item: any) => {
    setSchedulingItem(item);
    setScheduleMilestone(item.milestone || item.name || "");
    setScheduleDeadline(item.deadline_normalized || item.deadline || "");

    try {
      const rawDeps =
        item.latest_progress?.dependencies ||
        item.dependencies ||
        item.prerequisites;
      if (rawDeps) {
        const parsed =
          typeof rawDeps === "string" ? JSON.parse(rawDeps) : rawDeps;
        if (Array.isArray(parsed)) {
          setScheduleDependencies(parsed);
        } else {
          setScheduleDependencies([]);
        }
      } else {
        setScheduleDependencies([]);
      }
    } catch {
      setScheduleDependencies([]);
    }

    setShowScheduleModal(true);
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingItem || !scheduleDeadline) return;
    setSavingSchedule(true);
    try {
      const payload = {
        milestone: scheduleMilestone.trim() || schedulingItem.name,
        deadline: scheduleDeadline,
        deadline_text: scheduleDeadline,
        dependencies: scheduleDependencies,
      };
      const res = await apiClient.patch(
        API_ENDPOINTS.BASELINE.ITEM_SCHEDULE(id!, schedulingItem.id),
        payload,
      );
      if (res.data.success) {
        showNotification(
          "Deliverable scheduled on timeline successfully!",
          "success",
        );
        setShowScheduleModal(false);
        setSchedulingItem(null);
        setScheduleMilestone("");
        setScheduleDeadline("");
        setScheduleDependencies([]);

        const [baselineRes, versionsRes] = await Promise.all([
          apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)),
          apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)),
        ]);
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
        if (versionsRes.data.success) {
          setVersions(versionsRes.data.data);
        }
      }
    } catch (error: any) {
      showNotification(
        "Failed to schedule deliverable: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    setDeletingItem(true);
    try {
      const res = await apiClient.delete(
        API_ENDPOINTS.BASELINE.ITEM_DETAIL(id!, itemId),
      );
      if (res.data.success) {
        showNotification("Scope item deleted successfully!", "success");
        setDeletingItemId(null);

        const [baselineRes, versionsRes] = await Promise.all([
          apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)),
          apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)),
        ]);
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
        if (versionsRes.data.success) {
          setVersions(versionsRes.data.data);
        }
      }
    } catch (error: any) {
      showNotification(
        "Failed to delete item: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    } finally {
      setDeletingItem(false);
    }
  };

  const handleUpdateCompletionStatus = async (
    itemId: number,
    newStatus: string,
    options?: {
      completion_notes?: string;
      resolve_prerequisite_ids?: number[];
      resolve_prerequisite_names?: string[];
      resolve_upstream_scope_item_ids?: number[];
    },
  ) => {
    try {
      const payload: any = { completion_status: newStatus };
      if (options?.completion_notes) payload.completion_notes = options.completion_notes;
      if (options?.resolve_prerequisite_ids) payload.resolve_prerequisite_ids = options.resolve_prerequisite_ids;
      if (options?.resolve_prerequisite_names) payload.resolve_prerequisite_names = options.resolve_prerequisite_names;
      if (options?.resolve_upstream_scope_item_ids) payload.resolve_upstream_scope_item_ids = options.resolve_upstream_scope_item_ids;

      const res = await apiClient.patch(
        API_ENDPOINTS.BASELINE.ITEM_COMPLETION(id!, itemId),
        payload,
      );
      if (res.data.success) {
        showNotification(res.data.message, "success");
        const baselineRes = await apiClient.get(
          API_ENDPOINTS.BASELINE.LIST(id!),
        );
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
      }
    } catch (error: any) {
      showNotification(
        "Failed to update status: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    }
  };

  const handleRescheduleDeadline = async (
    itemId: number,
    newDeadline: string,
  ) => {
    try {
      const res = await apiClient.patch(
        API_ENDPOINTS.BASELINE.ITEM_COMPLETION(id!, itemId),
        { deadline: newDeadline },
      );
      if (res.data.success) {
        showNotification("Deliverable rescheduled successfully", "success");
        const baselineRes = await apiClient.get(
          API_ENDPOINTS.BASELINE.LIST(id!),
        );
        if (baselineRes.data.success) {
          setBaseline(baselineRes.data.data);
        }
      }
    } catch (error: any) {
      showNotification(
        "Failed to reschedule deliverable: " +
          (error.response?.data?.detail || "Server error"),
        "error",
      );
    }
  };

  const handleExtractClick = async () => {
    try {
      const res = await apiClient.get(API_ENDPOINTS.DOCUMENTS.LIST(id!));
      if (res.data.success) {
        // Filter documents that are COMPLETED and are EL or IFA
        const contracts = res.data.data.filter(
          (doc: any) =>
            doc.processing_status === "COMPLETED" &&
            (doc.document_type === "EL" || doc.document_type === "IFA"),
        );

        // Sort so the latest uploaded contract is first
        contracts.sort((a: any, b: any) => {
          const dateA = new Date(a.created_at || a.uploaded_at || 0).getTime();
          const dateB = new Date(b.created_at || b.uploaded_at || 0).getTime();
          if (dateB !== dateA) return dateB - dateA;
          return Number(b.id) - Number(a.id);
        });

        if (contracts.length === 0) {
          showNotification(
            "Please upload and process an Engagement Letter (EL) or Inter-Firm Approval (IFA) first.",
            "info",
          );
          return;
        }

        setEligibleDocs(contracts);
        setSelectedDocIds(contracts.length > 0 ? [contracts[0].id] : []);
        setShowExtractModal(true);
      }
    } catch (error) {
      showNotification("Failed to fetch project documents", "error");
    }
  };

  const confirmExtractAll = async () => {
    if (selectedDocIds.length === 0) return;
    setExtracting(true);
    setCompletedDocIds([]);
    try {
      const docsToExtract = eligibleDocs.filter((d) =>
        selectedDocIds.includes(d.id),
      );
      for (const doc of docsToExtract) {
        setExtractingDocId(doc.id);
        await apiClient.post(API_ENDPOINTS.BASELINE.EXTRACT(id!, doc.id), {
          mode: "DEEP_SCAN",
          execution_mode: "PERSIST_DRAFT",
        });
        // Start polling immediately in the global context
        startPolling(
          Number(id),
          doc.id,
          doc.document_name,
          0,
          doc.document_type || "EL",
        );
      }
      setShowExtractModal(false);
      showNotification(
        "Baseline extraction started in the background!",
        "success",
      );
    } catch (error: any) {
      showNotification(
        "Extraction failed: " +
          (error.response?.data?.message ||
            error.response?.data?.detail ||
            error.message ||
            "Server error"),
        "error",
      );
    } finally {
      setExtractingDocId(null);
      setExtracting(false);
    }
  };

  const handleExportWord = () => {
    if (!baseline) return;

    const content = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <title>Baseline Review Export</title>
        <!--[if gte mso 9]>
        <xml>
          <w:WordDocument>
            <w:View>Print</w:View>
            <w:Zoom>100</w:Zoom>
          </w:WordDocument>
        </xml>
        <![endif]-->
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 40px; color: #333333; }
          h1 { color: #002D62; border-bottom: 2px solid #002D62; padding-bottom: 5px; font-size: 24px; font-weight: bold; margin-bottom: 20px; }
          h2 { color: #111111; margin-top: 30px; font-size: 18px; border-bottom: 1px solid #dddddd; padding-bottom: 5px; }
          .item-card { border: 1px solid #dddddd; padding: 12px; margin-bottom: 15px; border-radius: 4px; background-color: #f9f9f9; }
          .item-title { font-weight: bold; color: #111111; font-size: 14px; margin-bottom: 4px; }
          .item-desc { color: #555555; font-size: 12px; margin-bottom: 8px; line-height: 1.4; }
          .evidence { font-style: italic; color: #444444; background-color: #f0f4f8; padding: 8px; border-left: 3px solid #005A9C; margin: 8px 0; font-size: 11px; }
          .meta { font-size: 11px; color: #777777; margin-top: 8px; border-top: 1px solid #eeeeee; padding-top: 4px; }
          .in-scope-badge { font-weight: bold; color: #2e7d32; }
          .out-scope-badge { font-weight: bold; color: #c62828; }
          .other-badge { font-weight: bold; color: #1565c0; }
          .project-details { background-color: #f4f6f8; border: 1px solid #dddddd; padding: 12px; margin-bottom: 20px; border-radius: 4px; }
          .project-details p { margin: 4px 0; font-size: 12px; color: #555555; }
          .project-details strong { color: #111111; }
        </style>
      </head>
      <body>
        <h1>Contract Scope Baseline Review Report</h1>
        <div class="project-details">
          <p><strong>Project Name:</strong> ${project?.project_name || "N/A"}</p>
          <p><strong>Start Date:</strong> ${formatDate(project?.start_date)}</p>
          <p><strong>End Date:</strong> ${formatDate(project?.end_date)}</p>
          <p><strong>Baseline Status:</strong> ${baseline.status}</p>
          <p><strong>Export Date:</strong> ${formatDate(new Date().toISOString())}</p>
        </div>
        <hr style="border: 0; border-top: 1px solid #dddddd; margin-bottom: 20px;" />
        
        <h2>In Scope Items (${inScopeItems.length})</h2>
        ${
          inScopeItems.length === 0
            ? "<p>No in-scope items identified.</p>"
            : inScopeItems
                .map(
                  (item: any) => `
          <div class="item-card">
            <div class="item-title">${item.scope_item_normalized || item.name}</div>
            <div class="item-desc"><strong>Original Text:</strong> "${item.source_quotation || item.name}"</div>
            <div class="item-desc"><strong>Reasoning:</strong> ${item.description || item.deadline_rationale || "Extracted contractual scope deliverable"}</div>
            ${(item.evidence_text || item.source_quotation) ? `<div class="evidence"><strong>Evidence:</strong> "${item.evidence_text || item.source_quotation}"</div>` : ""}
            <div class="meta">
              <span class="in-scope-badge">IN SCOPE</span> &bull; 
              <strong>Confidence:</strong> ${getConfidencePercent(item)}%
            </div>
          </div>
        `,
                )
                .join("")
        }

        <h2>Out of Scope Items (${outOfScopeItems.length})</h2>
        ${
          outOfScopeItems.length === 0
            ? "<p>No out-of-scope items identified.</p>"
            : outOfScopeItems
                .map(
                  (item: any) => `
          <div class="item-card">
            <div class="item-title">${item.scope_item_normalized || item.name}</div>
            <div class="item-desc"><strong>Original Text:</strong> "${item.source_quotation || item.name}"</div>
            <div class="item-desc"><strong>Reasoning:</strong> ${item.description || item.deadline_rationale || "Contractual exclusion / out-of-scope clause"}</div>
            ${(item.evidence_text || item.source_quotation) ? `<div class="evidence"><strong>Evidence:</strong> "${item.evidence_text || item.source_quotation}"</div>` : ""}
            <div class="meta">
              <span class="${item.scope_type === "OUT_OF_SCOPE" ? "out-scope-badge" : "other-badge"}">${item.scope_type}</span> &bull; 
              <strong>Confidence:</strong> ${getConfidencePercent(item)}%
            </div>
          </div>
        `,
                )
                .join("")
        }
      </body>
      </html>
    `;

    const blob = new Blob(["\ufeff" + content], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Project_${id}_Baseline_Review.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotification("Exported to Word Document successfully!", "success");
  };

  const handleExportPDF = () => {
    if (!baseline) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      showNotification(
        "Pop-up blocked! Please allow pop-ups to export PDF.",
        "error",
      );
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Project_${id}_Baseline_Review_Report</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; padding: 40px; color: #1f2937; line-height: 1.5; }
            h1 { font-size: 26px; font-weight: bold; color: #111827; border-bottom: 2px solid #e5e7eb; padding-bottom: 10px; margin-bottom: 8px; }
            .header-meta { font-size: 13px; color: #4b5563; margin-bottom: 30px; padding: 14px; background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; }
            .header-meta-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
            .header-meta-row:last-child { margin-bottom: 0; }
            .header-meta-item { flex: 1; }
            h2 { font-size: 18px; font-weight: bold; color: #374151; margin-top: 30px; margin-bottom: 15px; border-bottom: 1px solid #e5e7eb; padding-bottom: 6px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
            .column { display: flex; flex-direction: column; gap: 16px; }
            .item-card { border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; background-color: #f9fafb; page-break-inside: avoid; }
            .item-title { font-weight: bold; font-size: 15px; color: #111827; margin-bottom: 6px; }
            .item-desc { color: #4b5563; font-size: 13px; margin-bottom: 12px; }
            .evidence { font-style: italic; background-color: #f3f4f6; color: #374151; padding: 10px; border-left: 3px solid #2563eb; font-size: 11.5px; border-radius: 4px; margin-bottom: 12px; }
            .meta { display: flex; justify-content: space-between; font-size: 11.5px; color: #6b7280; border-top: 1px solid #f3f4f6; padding-top: 8px; }
            .badge-in { color: #059669; font-weight: 600; }
            .badge-out { color: #dc2626; font-weight: 600; }
            .badge-other { color: #2563eb; font-weight: 600; }
            @media print {
              body { padding: 0; }
              @page { margin: 1.5cm; }
            }
          </style>
        </head>
        <body>
          <h1>Contract Scope Baseline Review Report</h1>
          <div class="header-meta">
            <div class="header-meta-row">
              <div class="header-meta-item"><strong>Project Name:</strong> ${project?.project_name || "N/A"}</div>
              <div class="header-meta-item" style="text-align: right;"><strong>Baseline Status:</strong> ${baseline.status}</div>
            </div>
            <div class="header-meta-row">
              <div class="header-meta-item">
                <strong>Start Date:</strong> ${formatDate(project?.start_date)}
                &nbsp;&bull;&nbsp;
                <strong>End Date:</strong> ${formatDate(project?.end_date)}
              </div>
              <div class="header-meta-item" style="text-align: right;"><strong>Export Date:</strong> ${formatDate(new Date().toISOString())}</div>
            </div>
          </div>
          
          <div class="grid">
            <div class="column">
              <h2>In Scope (${inScopeItems.length})</h2>
              ${
                inScopeItems.length === 0
                  ? '<p style="color: #9ca3af; font-style: italic; font-size: 13px;">No in-scope items identified.</p>'
                  : inScopeItems
                      .map(
                        (item: any) => `
                <div class="item-card">
                  <div class="item-title">${item.scope_item_normalized || item.name}</div>
                  <div class="item-desc"><strong>Original Text:</strong> "${item.source_quotation || item.name}"</div>
                  <div class="item-desc"><strong>Reasoning:</strong> ${item.description || item.deadline_rationale || "Extracted contractual scope deliverable"}</div>
                  ${(item.evidence_text || item.source_quotation) ? `<div class="evidence"><strong>Evidence:</strong> "${item.evidence_text || item.source_quotation}"</div>` : ""}
                  <div class="meta">
                    <span class="badge-in">IN SCOPE</span>
                    <span>Confidence: ${getConfidencePercent(item)}%</span>
                  </div>
                </div>
              `,
                      )
                      .join("")
              }
            </div>
            
            <div class="column">
              <h2>Out of Scope (${outOfScopeItems.length})</h2>
              ${
                outOfScopeItems.length === 0
                  ? '<p style="color: #9ca3af; font-style: italic; font-size: 13px;">No out-of-scope items identified.</p>'
                  : outOfScopeItems
                      .map(
                        (item: any) => `
                <div class="item-card">
                  <div class="item-title">${item.scope_item_normalized || item.name}</div>
                  <div class="item-desc"><strong>Original Text:</strong> "${item.source_quotation || item.name}"</div>
                  <div class="item-desc"><strong>Reasoning:</strong> ${item.description || item.deadline_rationale || "Contractual exclusion / out-of-scope clause"}</div>
                  ${(item.evidence_text || item.source_quotation) ? `<div class="evidence"><strong>Evidence:</strong> "${item.evidence_text || item.source_quotation}"</div>` : ""}
                  <div class="meta">
                    <span class="${item.scope_type === "OUT_OF_SCOPE" ? "badge-out" : "badge-other"}">${item.scope_type}</span>
                    <span>Confidence: ${getConfidencePercent(item)}%</span>
                  </div>
                </div>
              `,
                      )
                      .join("")
              }
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    showNotification("Opened print view to export to PDF.", "success");
  };

  if (loading) return <Loader message="Loading contract scope baseline..." />;

  const renderBaselineProgressTimeline = () => {
    if (!evaluationProgress) return null;

    const status = evaluationProgress.status;
    const isFailed = status === "failed";
    const isCompleted = status === "completed";
    const errorText = evaluationProgress.error;

    // Monotonic step-based progress calculation (steady forward progression)
    const rawProgress = evaluationProgress.progress || 0;
    const activeIndex = mapStageToBaselineStepIndex(evaluationProgress.currentStage || "", rawProgress);
    const stepMinProgress = [18, 40, 64, 86, 96][activeIndex] ?? 12;
    const overallProgress = isCompleted
      ? 100
      : isFailed
        ? rawProgress
        : Math.min(99, Math.max(stepMinProgress, rawProgress));

    const getStepState = (index: number) => {
      if (status === "completed") return "completed";
      if (status === "failed") {
        if (index < activeIndex) return "completed";
        if (index === activeIndex) return "failed";
        return "pending";
      }

      if (index < activeIndex) return "completed";
      if (index === activeIndex) return "running";
      return "pending";
    };

    return (
      <div className="w-full bg-[#0b0e17]/90 border border-border-subtle rounded-3xl p-8 backdrop-blur-md shadow-2xl relative overflow-hidden max-w-4xl mx-auto my-8 animate-fade-in-up">
        <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full bg-cyan-500/10 blur-[60px]" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 rounded-full bg-purple-500/10 blur-[60px]" />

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
            <h2 className="text-xl font-bold tracking-tight text-text-primary flex items-center gap-2.5">
              {!isFailed && evaluationProgress.status !== "completed" && (
                <Loader2 className="w-5 h-5 text-cyan-600 dark:text-cyan-400 animate-spin" />
              )}
              {evaluationProgress.status === "completed" && (
                <CheckCircle2 className="w-5 h-5 text-green-400" />
              )}
              {isFailed && <AlertTriangle className="w-5 h-5 text-rose-500" />}
              <span>Baseline Scope Extraction in Progress...</span>
            </h2>
            <p className="text-text-muted text-xs mt-1">
              AI agents are analyzing and classifying contract scope sections
              and deliverables.
            </p>
          </div>
          <div className="flex items-center gap-4 md:gap-6">
            <div className="text-right">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                Elapsed Time
              </p>
              <p className="text-lg font-black text-text-primary font-mono">
                {elapsedTime}s
              </p>
            </div>
            <div className="h-8 w-px bg-bg-hover" />
            <div className="text-right">
              <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                Overall Progress
              </p>
              <p className="text-lg font-black text-cyan-600 dark:text-cyan-400 font-mono">
                {overallProgress}%
              </p>
            </div>
            {!isCompleted && !isFailed && (
              <button
                onClick={async () => {
                  await cancelProgress(Number(id), activeDocId || evaluationProgress?.document_id);
                  // Refresh baseline and versions
                  try {
                    const [baselineRes, versionsRes] = await Promise.all([
                      apiClient.get(API_ENDPOINTS.BASELINE.LIST(id!)),
                      apiClient.get(API_ENDPOINTS.BASELINE.VERSIONS(id!)),
                    ]);
                    if (baselineRes.data.success) setBaseline(baselineRes.data.data);
                    if (versionsRes.data.success) setVersions(versionsRes.data.data);
                  } catch (e) {
                    console.error("Failed to refresh baseline after cancel:", e);
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 text-xs font-bold transition-all shadow-sm cursor-pointer ml-1"
                title="Stop extraction process and clean up draft data"
              >
                <Square className="w-3.5 h-3.5 fill-rose-500/30" />
                <span>Stop Extraction</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-3 bg-bg-base border border-border-subtle rounded-full overflow-hidden p-0.5 mb-8 shadow-inner">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 via-cyan-400 to-indigo-500 transition-all duration-500 ease-out shadow-[0_0_12px_rgba(6,182,212,0.4)]"
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        {isFailed && errorText && (
          <div className="mb-8 p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-300 dark:border-rose-500/30 rounded-2xl flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-rose-700 dark:text-rose-300">
                Extraction Pipeline Error
              </h4>
              <p className="text-xs text-rose-700/80 dark:text-rose-200/80 mt-1 font-mono break-all">
                {errorText}
              </p>
            </div>
          </div>
        )}

        {/* Step-by-Step Vertical Timeline */}
        <div className="relative border-l border-border-subtle/80 ml-4 pl-8 space-y-6">
          {baselineSteps.map((step, idx) => {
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
                <Loader2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400 animate-spin" />
              );
              iconBgClass =
                "bg-bg-base border-[#00e5ff] scale-110 shadow-lg shadow-cyan-500/10";
              textClass = "text-text-primary font-bold";
            } else if (state === "failed") {
              iconElement = <X className="w-4 h-4 text-text-primary" />;
              iconBgClass =
                "bg-red-600 shadow-lg shadow-rose-500/20 border-transparent scale-100";
              textClass = "text-rose-500 dark:text-rose-400 font-bold";
            } else {
              iconElement = <Circle className="w-3 h-3 text-gray-750" />;
              iconBgClass = "bg-bg-base border-border-subtle scale-90";
              textClass = "text-gray-600";
            }

            return (
              <div key={step.key} className="relative group">
                <div
                  className={`absolute -left-[41px] top-1 w-6 h-6 rounded-full border flex items-center justify-center transition-all duration-300 ${iconBgClass}`}
                >
                  {iconElement}
                </div>
                <div
                  className={`p-4 rounded-2xl border transition-all duration-300 ${
                    state === "running"
                      ? "bg-bg-card/60 border-cyan-500/30 shadow-lg shadow-cyan-500/5"
                      : state === "completed"
                        ? "bg-bg-base border-border-subtle"
                        : "bg-bg-base border-border-subtle opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h4
                      className={`text-sm font-semibold tracking-tight ${textClass}`}
                    >
                      {step.name}
                    </h4>
                    {state === "running" && (
                      <span className="text-[10px] font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-widest bg-cyan-500/10 px-2.5 py-0.5 rounded-full border border-cyan-500/20 animate-pulse">
                        Running...
                      </span>
                    )}
                    {state === "completed" && (
                      <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                        Done
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-text-muted mt-1">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Processing Duration Notice */}
        <div className="mt-8 pt-4 border-t border-border-subtle/50 flex items-start gap-2.5 text-text-muted text-xs leading-relaxed bg-bg-card/40 p-3.5 rounded-2xl border border-border-subtle/30">
          <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-text-primary">Note:</strong> Processing time may take from a few seconds to a few minutes depending on document size, token volume, internet speed, and LLM model response latency.
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 bg-transparent p-6 md:p-10 relative overflow-hidden">
      <div className="max-w-6xl mx-auto">
        {/* Page header and action buttons */}
        <div className="flex justify-between items-center mb-8">
          <div className="flex gap-4 items-center">
            <h1 className="text-3xl font-bold">Baseline Review</h1>
          </div>
          <div className="flex gap-4 items-center">
            {baseline && baseline.status && (
              <span
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider ${
                  baseline.status === "APPROVED"
                    ? "bg-emerald-100 dark:bg-green-600/20 border border-emerald-300 dark:border-green-500/40 text-emerald-800 dark:text-green-300 shadow-sm"
                    : "bg-amber-100 dark:bg-amber-600/20 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300 shadow-sm"
                }`}
              >
                Status: {baseline.status}
              </span>
            )}

            {user?.role !== "PROJECT_LEAD" &&
              project?.monitoring_status !== "CLOSED" &&
              hasAnyBaselineDocUploaded && (
                <button
                  onClick={handleExtractClick}
                  disabled={isCurrentBaselineExtracting || extracting}
                  className={`group relative inline-flex items-center justify-center gap-2 px-6 py-2.5 font-semibold text-white transition-all duration-300 rounded-lg ${
                    isCurrentBaselineExtracting || extracting
                      ? "bg-gray-700/60 text-gray-400 opacity-60 cursor-not-allowed shadow-none"
                      : "bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:from-indigo-400 hover:via-purple-400 hover:to-pink-400 shadow-[0_0_15px_rgba(168,85,247,0.4)] hover:shadow-[0_0_25px_rgba(236,72,153,0.6)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                  }`}
                  title={isCurrentBaselineExtracting || extracting ? "Extraction in progress..." : "Extract Baseline"}
                >
                  {isCurrentBaselineExtracting || extracting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-pink-300" />
                      <span className="tracking-wide text-sm">
                        Extracting...
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-pink-100 group-hover:animate-pulse" />
                      <span className="tracking-wide text-sm">
                        Extract Baseline
                      </span>
                    </>
                  )}
                  <div className="absolute inset-0 rounded-lg ring-1 ring-inset ring-white/20 pointer-events-none"></div>
                </button>
              )}
            {baseline &&
              baseline.status === "DRAFT" &&
              (user?.role === "ENGAGEMENT_MANAGER" || user?.role === "ADMIN") &&
              project?.monitoring_status !== "CLOSED" && (
                <div className="flex items-center gap-2">
                  {isHitlBlocked && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/15 border border-red-500/40 text-red-400 animate-pulse" title="Timeline contradiction detected — resolve below before approving">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                      Timeline Conflict — Resolve First
                    </span>
                  )}
                  {pendingReviewItems.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 border border-amber-500/40 text-amber-400" title="Approval is blocked until pending review items are resolved or audited override is provided">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      {pendingReviewItems.length} Review Gate(s) Pending
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={isApproving || pendingReviewItems.length > 0 || isHitlBlocked}
                    title={
                      isHitlBlocked
                        ? "Approval blocked: Timeline contradiction must be resolved first. See the alert below."
                        : pendingReviewItems.length > 0
                        ? "Approval blocked: 3 scope items remain in PENDING_REVIEW status"
                        : "Approve Baseline"
                    }
                    className={`group relative inline-flex items-center justify-center gap-2 px-6 py-2.5 font-semibold text-white transition-all duration-300 rounded-lg ${
                      pendingReviewItems.length > 0 || isHitlBlocked
                        ? "bg-gray-700/60 text-gray-400 opacity-60 cursor-not-allowed shadow-none border border-gray-600/30"
                        : "bg-gradient-to-r from-emerald-500 via-teal-500 to-green-600 hover:from-emerald-400 hover:via-teal-400 hover:to-green-500 shadow-[0_0_15px_rgba(16,185,129,0.4)] hover:shadow-[0_0_25px_rgba(20,184,166,0.6)] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                    }`}
                  >
                    {isApproving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-100" />
                        <span className="tracking-wide text-sm">
                          Approving...
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-100 group-hover:scale-110 transition-transform" />
                        <span className="tracking-wide text-sm">
                          Approve Baseline
                        </span>
                      </>
                    )}
                    <div className="absolute inset-0 rounded-lg ring-1 ring-inset ring-white/20 pointer-events-none"></div>
                  </button>
                </div>
              )}
          </div>
        </div>

        {/* Status display section */}
        {isCurrentBaselineExtracting ? (
          renderBaselineProgressTimeline()
        ) : !isBaselineExtracted ? (
          <div className="flex flex-col items-center justify-center min-h-[calc(100vh-250px)] w-full">
            {!hasAnyBaselineDocUploaded ? (
              <div className="text-center py-16 px-12 bg-bg-card/40 border border-border-subtle rounded-2xl animate-fade-in-up max-w-2xl w-full mx-auto backdrop-blur-md">
                <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto mb-4">
                  <AlertTriangle className="w-7 h-7 text-amber-500" />
                </div>
                <h3 className="text-xl font-bold text-text-primary mb-2">
                  No Contract Documents Uploaded
                </h3>
                <p className="text-xs text-text-muted max-w-md mx-auto mb-6">
                  Please upload an Engagement Letter (EL) or Inter-Firm Approval (IFA) in the Document Cockpit first to extract the scope baseline.
                </p>
                <Link
                  to={`/projects/${id}/cockpit`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#FF5A14] hover:bg-[#F56B2F] text-white text-xs font-bold rounded-lg shadow-sm transition-all"
                >
                  <UploadCloud className="w-4 h-4" />
                  Upload Document
                </Link>
              </div>
            ) : (
              <div className="text-center py-16 px-12 bg-bg-card/40 border border-border-subtle rounded-2xl animate-fade-in-up max-w-2xl w-full mx-auto backdrop-blur-md">
                <div className="w-14 h-14 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-7 h-7 text-purple-400" />
                </div>
                <h3 className="text-xl font-bold text-text-primary mb-2">
                  Baseline Scope Not Extracted Yet
                </h3>
                <p className="text-xs text-text-muted max-w-md mx-auto mb-6">
                  Contract documents are ready. Click Extract Baseline to detect deliverables, milestones, and scope boundaries.
                </p>
                {user?.role !== "PROJECT_LEAD" && project?.monitoring_status !== "CLOSED" && (
                  <button
                    onClick={handleExtractClick}
                    disabled={isCurrentBaselineExtracting || extracting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 hover:from-indigo-400 hover:via-purple-400 hover:to-pink-400 text-white text-xs font-bold rounded-lg shadow-md transition-all cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    Extract Baseline
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            {/* ── HITL: Timeline Contradiction Resolution Banner ── */}
            {isHitlBlocked && hitlConflict && (
              <div className="mb-6">
                <TimelineConflictResolver
                  projectId={id!}
                  conflict={hitlConflict}
                  onResolved={async () => {
                    await fetchData();
                    setBaselineMainView("SCOPE_TIMELINE");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    showNotification("Timeline conflict resolved — switched to Scope & Timeline for review.", "success");
                  }}
                />
              </div>
            )}

            {/* Primary Workspace Tabs: Non-overlapping Agentic Review Views */}
            {(() => {
              const overrunCount = (finalArtifact?.work_items || []).filter((w: any) => {
                if (w?.schedule_status === "OVERRUN") return true;
                const d = w?.user_override_date || w?.predicted_deadline || w?.deadline || "";
                const cEnd = finalArtifact?.contract?.contract_end_date || "";
                return /^\d{4}-\d{2}-\d{2}/.test(d) && /^\d{4}-\d{2}-\d{2}/.test(cEnd) && d.slice(0, 10) > cEnd.slice(0, 10);
              }).length;
              const prereqCount = finalArtifact?.customer_dependencies?.length || 0;

              return (
                <div className="flex flex-wrap items-center gap-2.5 mb-6">
                  <button
                    type="button"
                    onClick={() => setBaselineMainView("SCOPE_TIMELINE")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      baselineMainView === "SCOPE_TIMELINE"
                        ? "bg-[#FF5A14] hover:bg-[#e84f0e] text-white shadow-sm shadow-[#FF5A14]/25 border border-[#FF5A14]"
                        : "bg-bg-card hover:bg-bg-hover text-text-primary border border-border-subtle shadow-xs"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Scope & Timeline</span>
                    {inScopeItems.length > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded-full font-mono ${
                          baselineMainView === "SCOPE_TIMELINE"
                            ? "bg-white/25 text-white"
                            : "bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-gray-200"
                        }`}
                      >
                        {inScopeItems.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBaselineMainView("SCHEDULE_CAPACITY")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      baselineMainView === "SCHEDULE_CAPACITY"
                        ? "bg-[#FF5A14] hover:bg-[#e84f0e] text-white shadow-sm shadow-[#FF5A14]/25 border border-[#FF5A14]"
                        : "bg-bg-card hover:bg-bg-hover text-text-primary border border-border-subtle shadow-xs"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Schedule & Capacity</span>
                    {overrunCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded-full font-semibold ${
                          baselineMainView === "SCHEDULE_CAPACITY"
                            ? "bg-white/25 text-white"
                            : "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30"
                        }`}
                      >
                        {overrunCount} Overrun
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setBaselineMainView("DEPENDENCIES_RISKS")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                      baselineMainView === "DEPENDENCIES_RISKS"
                        ? "bg-[#FF5A14] hover:bg-[#e84f0e] text-white shadow-sm shadow-[#FF5A14]/25 border border-[#FF5A14]"
                        : "bg-bg-card hover:bg-bg-hover text-text-primary border border-border-subtle shadow-xs"
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Dependencies & Risks</span>
                    {prereqCount > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded-full font-mono ${
                          baselineMainView === "DEPENDENCIES_RISKS"
                            ? "bg-white/25 text-white"
                            : "bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-gray-200"
                        }`}
                      >
                        {prereqCount}
                      </span>
                    )}
                  </button>
                </div>
              );
            })()}

            {baselineMainView === "SCHEDULE_CAPACITY" || baselineMainView === "DEPENDENCIES_RISKS" ? (
              <Step10AnalysisView
                projectId={id!}
                documentId={activeDocId || (documents && (documents.find((d: any) => d.document_type === 'EL')?.id || documents[0]?.id))}
                sectionMode={baselineMainView === "DEPENDENCIES_RISKS" ? "RISKS" : "PLANNER"}
                baselineStatus={baseline?.status}
                teamDevelopers={project?.developers || project?.team_size || 5}
                utilisationRate={0.8}
                onPersistSuccess={fetchData}
              />
            ) : (
              <>
                <div className="mb-8 border-b border-border-subtle"></div>

                {/* Contractual Commitments, Governance Cadences & SLAs */}
                <BaselineCommitments
                  commitments={baseline?.commitments}
                  scopeItems={baseline?.scope_items}
                />

                <BaselineTimeline
              timelineItems={timelineItems}
              recurringGroups={recurringGroups}
              selectedDeliverableId={selectedDeliverableId}
              setSelectedDeliverableId={setSelectedDeliverableId}
              activeIndex={activeIndex}
              handlePrev={handlePrev}
              handleNext={handleNext}
              timelineContainerRef={timelineContainerRef}
              getMilestoneData={getMilestoneData}
              milestoneMap={milestoneMap}
              user={user}
              project={project}
              handleUpdateCompletionStatus={handleUpdateCompletionStatus}
              handleRescheduleDeadline={handleRescheduleDeadline}
              formatDate={formatDate}
              teamDevelopers={project?.developers || project?.team_size || 5}
              utilisationRate={0.8}
            />

            <BaselineScopeItems
              user={user}
              project={project}
              baseline={baseline}
              showExportDropdown={showExportDropdown}
              setShowExportDropdown={setShowExportDropdown}
              handleExportWord={handleExportWord}
              handleExportPDF={handleExportPDF}
              getItemVersion={getItemVersion}
              formatDate={formatDate}
              setShowAddItemModal={setShowAddItemModal}
              setShowExtractModal={setShowExtractModal}
              inScopeItems={inScopeItems}
              outOfScopeItems={outOfScopeItems}
              pendingReviewItems={pendingReviewItems}
              contextualRecords={contextualRecords}
              governanceObligations={governanceObligations}
              setDeletingItemId={setDeletingItemId}
              onOpenScheduleModal={handleOpenScheduleModal}
              onRefreshBaseline={fetchData}
            />
            {/* Baseline Version History */}
            {versions && versions.length > 0 && (
              <div className="mt-16">
                <div className="mb-12 border-b border-border-subtle"></div>
                <h2 className="text-2xl font-bold mb-6">
                  Baseline Version History
                </h2>
                <div className="space-y-4">
                  {versions.map((ver) => {
                    const isExpanded = !!expandedVersions[ver.id];
                    const displayVersion = `Version ${ver.version} (v${ver.version})`;

                    // Filtering scope items for version history:
                    // If version === 1, show all items.
                    // If version > 1, show only items where source_document_id === ver.source_document_id.
                    const rawItems = (ver.scope_items || []).filter(
                      (i: any) => i.category !== "MILESTONE",
                    );
                    const filteredItems =
                      ver.version === 1
                        ? rawItems
                        : rawItems.filter(
                            (item: any) =>
                              item.source_document_id ===
                              ver.source_document_id,
                          );

                    const inScope = filteredItems.filter(
                      (i: any) =>
                        i.scope_type === "IN_SCOPE" &&
                        i.category !== "MILESTONE",
                    );
                    const outOfScope = filteredItems.filter(
                      (i: any) =>
                        i.scope_type === "OUT_OF_SCOPE" &&
                        i.category !== "MILESTONE",
                    );
                    const uncertain = filteredItems.filter(
                      (i: any) =>
                        i.scope_type === "UNCERTAIN" &&
                        i.category !== "MILESTONE",
                    );

                    const approvedDate = formatDate(ver.approved_at);
                    const createdDate = formatDate(ver.created_at);

                    return (
                      <div
                        key={ver.id}
                        className="border border-border-subtle rounded-xl bg-bg-card/30 backdrop-blur-md overflow-hidden transition-all duration-300"
                      >
                        {/* Header */}
                        <button
                          onClick={() =>
                            setExpandedVersions((prev) => ({
                              ...prev,
                              [ver.id]: !isExpanded,
                            }))
                          }
                          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-bg-hover transition-colors cursor-pointer select-none"
                        >
                          <div className="flex flex-wrap items-center gap-4">
                            <span className="text-lg font-bold text-text-primary">
                              {displayVersion}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded text-xs font-bold shadow-xs ${
                                ver.status === "APPROVED"
                                  ? "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/20"
                                  : ver.status === "SUPERSEDED"
                                    ? "bg-gray-100 dark:bg-gray-500/10 text-gray-700 dark:text-text-muted border border-gray-300 dark:border-gray-500/20"
                                    : "bg-amber-100 dark:bg-amber-500/10 text-amber-800 dark:text-amber-400 border border-amber-300 dark:border-amber-500/20"
                              }`}
                            >
                              {ver.status}
                            </span>
                            {ver.document_name && (
                              <span className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">
                                Doc: {ver.document_name}
                              </span>
                            )}
                            <span className="text-xs text-text-muted">
                              {ver.status === "APPROVED"
                                ? `Approved on: ${approvedDate}`
                                : `Created on: ${createdDate}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-xs text-text-muted font-semibold bg-bg-hover px-2.5 py-1 rounded-full">
                              {filteredItems.length}{" "}
                              {filteredItems.length === 1 ? "item" : "items"}
                            </span>
                            <ChevronDown
                              className={`w-5 h-5 text-text-muted transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                            />
                          </div>
                        </button>

                        {/* Collapsible Content */}
                        {isExpanded && (
                          <div className="px-6 pb-6 pt-2 border-t border-border-subtle animate-fadeIn bg-bg-base">
                            {filteredItems.length === 0 ? (
                              <p className="text-text-muted text-sm py-4 italic text-center">
                                No scope items found for this baseline version.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
                                {/* In Scope */}
                                <div className="bg-bg-card/40 p-5 rounded-lg border border-border-subtle/80">
                                  <h4 className="text-sm font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider mb-4 border-b border-border-subtle pb-2">
                                    In Scope ({inScope.length})
                                  </h4>
                                  {inScope.length === 0 ? (
                                    <p className="text-gray-600 text-xs italic">
                                      No in-scope items.
                                    </p>
                                  ) : (
                                    <div className="space-y-3 max-h-[460px] overflow-y-auto pr-2 custom-scrollbar">
                                      {inScope.map((item: any) => (
                                        <div
                                          key={item.id}
                                          className="p-3 bg-bg-hover rounded-lg border border-border-subtle/50 flex flex-col justify-between gap-2"
                                        >
                                          <div>
                                            <p className="text-xs font-semibold text-text-primary">
                                              {item.scope_item_normalized ||
                                                item.name}
                                            </p>
                                            <details className="mt-1 group cursor-pointer">
                                              <summary className="text-[10px] font-bold text-text-muted uppercase tracking-wider hover:text-text-secondary transition-colors list-none flex items-center">
                                                <span className="mr-1 transition-transform group-open:rotate-90">
                                                  ▶
                                                </span>
                                                Details
                                              </summary>
                                              <div className="mt-2 space-y-2">
                                                {item.description && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Reasoning
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.description}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.evidence_text && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Evidence
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.evidence_text}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.name &&
                                                  item.scope_item_normalized && (
                                                    <div>
                                                      <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                        Original
                                                      </h5>
                                                      <p className="text-[11px] text-text-muted font-serif italic">
                                                        {item.name}
                                                      </p>
                                                    </div>
                                                  )}
                                              </div>
                                            </details>
                                          </div>
                                          {item.deadline && (
                                            <div className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800/20 w-fit flex items-center gap-1 mt-1 shadow-xs">
                                              <Clock className="w-3 h-3 text-purple-500 dark:text-purple-400" />
                                              {formatDate(item.deadline)}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                {/* Out of Scope & Uncertain */}
                                <div className="space-y-6">
                                  {/* Out of Scope */}
                                  <div className="bg-bg-card/40 p-5 rounded-lg border border-border-subtle/80">
                                    <h4 className="text-sm font-bold text-rose-800 dark:text-rose-400 uppercase tracking-wider mb-4 border-b border-border-subtle pb-2">
                                      Out of Scope ({outOfScope.length})
                                    </h4>
                                    {outOfScope.length === 0 ? (
                                      <p className="text-gray-600 text-xs italic">
                                        No out-of-scope items.
                                      </p>
                                    ) : (
                                      <div className="space-y-3 max-h-[460px] overflow-y-auto pr-2 custom-scrollbar">
                                        {outOfScope.map((item: any) => (
                                          <div
                                            key={item.id}
                                            className="p-3 bg-bg-hover rounded-lg border border-border-subtle/50"
                                          >
                                            <p className="text-xs font-semibold text-text-primary">
                                              {item.scope_item_normalized ||
                                                item.name}
                                            </p>
                                            <details className="mt-1 group cursor-pointer">
                                              <summary className="text-[10px] font-bold text-text-muted uppercase tracking-wider hover:text-text-secondary transition-colors list-none flex items-center">
                                                <span className="mr-1 transition-transform group-open:rotate-90">
                                                  ▶
                                                </span>
                                                Details
                                              </summary>
                                              <div className="mt-2 space-y-2">
                                                {item.description && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Reasoning
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.description}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.evidence_text && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Evidence
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.evidence_text}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.name &&
                                                  item.scope_item_normalized && (
                                                    <div>
                                                      <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                        Original
                                                      </h5>
                                                      <p className="text-[11px] text-text-muted font-serif italic">
                                                        {item.name}
                                                      </p>
                                                    </div>
                                                  )}
                                              </div>
                                            </details>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {/* Uncertain */}
                                  {uncertain.length > 0 && (
                                    <div className="bg-bg-card/40 p-5 rounded-lg border border-border-subtle/80">
                                      <h4 className="text-sm font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider mb-4 border-b border-border-subtle pb-2">
                                        Uncertain ({uncertain.length})
                                      </h4>
                                      <div className="space-y-3 max-h-[460px] overflow-y-auto pr-2 custom-scrollbar">
                                        {uncertain.map((item: any) => (
                                          <div
                                            key={item.id}
                                            className="p-3 bg-bg-hover rounded-lg border border-border-subtle/50"
                                          >
                                            <p className="text-xs font-semibold text-text-primary">
                                              {item.scope_item_normalized ||
                                                item.name}
                                            </p>
                                            <details className="mt-1 group cursor-pointer">
                                              <summary className="text-[10px] font-bold text-text-muted uppercase tracking-wider hover:text-text-secondary transition-colors list-none flex items-center">
                                                <span className="mr-1 transition-transform group-open:rotate-90">
                                                  ▶
                                                </span>
                                                Details
                                              </summary>
                                              <div className="mt-2 space-y-2">
                                                {item.description && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Reasoning
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.description}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.evidence_text && (
                                                  <div>
                                                    <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                      Evidence
                                                    </h5>
                                                    <p className="text-[11px] text-text-muted italic">
                                                      {item.evidence_text}
                                                    </p>
                                                  </div>
                                                )}
                                                {item.name &&
                                                  item.scope_item_normalized && (
                                                    <div>
                                                      <h5 className="text-[9px] font-bold text-text-muted uppercase tracking-wider">
                                                        Original
                                                      </h5>
                                                      <p className="text-[11px] text-text-muted font-serif italic">
                                                        {item.name}
                                                      </p>
                                                    </div>
                                                  )}
                                              </div>
                                            </details>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
              </>
            )}
          </div>
        )}

        <BaselineModals
          showExtractModal={showExtractModal}
          setShowExtractModal={setShowExtractModal}
          extracting={extracting}
          extractingDocId={extractingDocId}
          setExtractingDocId={setExtractingDocId}
          eligibleDocs={eligibleDocs}
          confirmExtractAll={confirmExtractAll}
          completedDocIds={completedDocIds}
          selectedDocIds={selectedDocIds}
          toggleDocSelection={toggleDocSelection}
          showAddItemModal={showAddItemModal}
          setShowAddItemModal={setShowAddItemModal}
          handleAddItem={handleAddItem}
          newItemScopeType={newItemScopeType}
          setNewItemScopeType={setNewItemScopeType}
          newItemName={newItemName}
          setNewItemName={setNewItemName}
          newItemDescription={newItemDescription}
          setNewItemDescription={setNewItemDescription}
          newItemEvidence={newItemEvidence}
          setNewItemEvidence={setNewItemEvidence}
          newItemMilestone={newItemMilestone}
          setNewItemMilestone={setNewItemMilestone}
          newItemDeadline={newItemDeadline}
          setNewItemDeadline={setNewItemDeadline}
          addingItem={addingItem}
          deletingItemId={deletingItemId}
          setDeletingItemId={setDeletingItemId}
          handleDeleteItem={handleDeleteItem}
          deletingItem={deletingItem}
          showScheduleModal={showScheduleModal}
          setShowScheduleModal={setShowScheduleModal}
          schedulingItem={schedulingItem}
          scheduleMilestone={scheduleMilestone}
          setScheduleMilestone={setScheduleMilestone}
          scheduleDeadline={scheduleDeadline}
          setScheduleDeadline={setScheduleDeadline}
          scheduleDependencies={scheduleDependencies}
          setScheduleDependencies={setScheduleDependencies}
          availablePredecessors={inScopeItems}
          handleConfirmSchedule={handleConfirmSchedule}
          savingSchedule={savingSchedule}
        />

        {notification && (
          <div className="fixed top-6 right-6 z-50 max-w-sm w-full bg-[#111827] border border-border-strong rounded-2xl p-4 shadow-2xl flex gap-3 animate-slideIn select-none">
            <div className="flex-1">
              <p
                className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${
                  notification.type === "success"
                    ? "text-emerald-400"
                    : notification.type === "error"
                      ? "text-rose-500 dark:text-rose-400"
                      : "text-cyan-600 dark:text-cyan-400"
                }`}
              >
                {notification.type === "success"
                  ? "Success"
                  : notification.type === "error"
                    ? "Error"
                    : "Notice"}
              </p>
              <p className="text-sm text-text-primary">
                {notification.message}
              </p>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="text-text-muted hover:text-text-primary transition-colors text-lg font-bold self-start leading-none"
            >
              &times;
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
