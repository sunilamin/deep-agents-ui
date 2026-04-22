"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Shield,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  Pencil,
  User,
  Bot,
  BoltIcon,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  CaseAnalysis,
  Plan,
  PlanStep,
  PlanStepType,
  DetectionClassification,
  ConfidenceLevel,
} from "@/app/types/types";

interface ClassificationApprovalCardProps {
  analysis: CaseAnalysis;
  plan: Plan;
  onResume?: (value: any) => void;
  isLoading?: boolean;
  username?: string;
  readOnly?: boolean;
}

const CLASSIFICATION_OPTIONS: DetectionClassification[] = [
  "DECISIVE_TRUE_POSITIVE",
  "LIKELY_TRUE_POSITIVE",
  "LIKELY_FALSE_POSITIVE",
  "DECISIVE_FALSE_POSITIVE",
];

const CLASSIFICATION_COLORS: Record<DetectionClassification, string> = {
  DECISIVE_TRUE_POSITIVE:
    "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  LIKELY_TRUE_POSITIVE:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  LIKELY_FALSE_POSITIVE:
    "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  DECISIVE_FALSE_POSITIVE:
    "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
};

const CONFIDENCE_LABELS: Record<string, string> = {
  completeness: "Completeness",
  threat_intel_quality: "Threat Intel",
  narrative_strength: "Narrative",
  behavioral_coherence: "Behavioral",
};

const CONFIDENCE_COLORS: Record<ConfidenceLevel, string> = {
  HIGH: "text-green-600 dark:text-green-400",
  MEDIUM: "text-yellow-600 dark:text-yellow-400",
  LOW: "text-red-600 dark:text-red-400",
};

const STEP_TYPE_CONFIG: Record<
  PlanStepType,
  { icon: typeof User; label: string; color: string }
> = {
  user_action: {
    icon: User,
    label: "User Action",
    color: "text-blue-600 dark:text-blue-400",
  },
  agent_action: {
    icon: Bot,
    label: "Agent Action",
    color: "text-purple-600 dark:text-purple-400",
  },
  automation: {
    icon: BoltIcon,
    label: "Automation",
    color: "text-amber-600 dark:text-amber-400",
  },
};

function StepTypeIcon({
  type,
  size = 14,
}: {
  type: PlanStepType;
  size?: number;
}) {
  const config = STEP_TYPE_CONFIG[type] || STEP_TYPE_CONFIG.agent_action;
  const Icon = config.icon;
  return <Icon size={size} className={config.color} />;
}

export function ClassificationApprovalCard({
  analysis,
  plan,
  onResume,
  isLoading,
  username,
  readOnly,
}: ClassificationApprovalCardProps) {
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const [feedback, setFeedback] = useState("");
  const [editedSteps, setEditedSteps] = useState<PlanStep[]>(() =>
    JSON.parse(JSON.stringify(plan.steps))
  );
  const [overrideClassification, setOverrideClassification] =
    useState<DetectionClassification | null>(null);

  const toggleStep = (index: number) => {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleApprove = () => {
    const value: any = { action: "approved", username };
    if (overrideClassification && overrideClassification !== analysis.classification) {
      value.classification = overrideClassification;
    }
    onResume?.(value);
  };

  const handleReject = () => {
    if (mode === "reject") {
      const value: any = { action: "rejected", comment: feedback.trim(), username };
      if (overrideClassification && overrideClassification !== analysis.classification) {
        value.classification = overrideClassification;
      }
      onResume?.(value);
    } else {
      setMode("reject");
    }
  };

  const handleSaveEdit = () => {
    const editedPlan = {
      ...plan,
      steps: editedSteps.map((s, i) => ({ ...s, step_number: i + 1 })),
    };
    const value: any = { action: "approved", plan: editedPlan, username };
    if (overrideClassification && overrideClassification !== analysis.classification) {
      value.classification = overrideClassification;
    }
    onResume?.(value);
  };

  const updateStep = (index: number, updates: Partial<PlanStep>) => {
    setEditedSteps((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const removeStep = (index: number) => {
    setEditedSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const addStep = () => {
    setEditedSteps((prev) => [
      ...prev,
      {
        step_number: prev.length + 1,
        step_type: "agent_action" as PlanStepType,
        title: "",
        description: "",
        rationale: "",
        refs: [],
        status: "pending" as const,
      },
    ]);
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= editedSteps.length) return;
    setEditedSteps((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const steps = mode === "edit" ? editedSteps : plan.steps;
  const activeClassification = overrideClassification ?? analysis.classification;

  return (
    <div className="w-full rounded-md border border-border bg-muted/30 p-4">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-foreground">
          <Shield size={16} className="text-amber-500" />
          <span className="text-xs font-semibold uppercase tracking-wider">
            Classification Requires Approval
          </span>
        </div>
        <span className="text-xs text-muted-foreground">
          rev. {plan.revision_number}
        </span>
      </div>

      {/* Classification */}
      <div className="mb-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Classification
        </span>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {!readOnly ? (
            CLASSIFICATION_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                disabled={isLoading}
                onClick={() => setOverrideClassification(opt)}
                className={cn(
                  "rounded-sm px-2 py-0.5 text-xs font-medium transition-colors",
                  activeClassification === opt
                    ? CLASSIFICATION_COLORS[opt]
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                )}
              >
                {opt.replace(/_/g, " ")}
              </button>
            ))
          ) : (
            <span
              className={cn(
                "rounded-sm px-2 py-0.5 text-xs font-medium",
                CLASSIFICATION_COLORS[analysis.classification]
              )}
            >
              {analysis.classification.replace(/_/g, " ")}
            </span>
          )}
        </div>
      </div>

      {/* Confidence Factors */}
      <div className="mb-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Confidence
        </span>
        <div className="mt-1.5 flex flex-wrap gap-3">
          {Object.entries(analysis.confidence).map(([key, level]) => {
            const label = CONFIDENCE_LABELS[key] ?? key;
            const color = CONFIDENCE_COLORS[level as ConfidenceLevel] ?? "text-muted-foreground";
            return (
              <div key={key} className="flex items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{label}:</span>
                <span className={cn("text-[10px] font-medium", color)}>
                  {level}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Statement */}
      <div className="mb-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Statement
        </span>
        <p className="mt-1 text-sm text-foreground">{analysis.statement}</p>
      </div>

      {/* Plan Objective */}
      <div className="mb-3">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Plan Objective
        </span>
        <p className="mt-1 text-sm text-foreground">{plan.objective}</p>
      </div>

      {/* Steps */}
      <div className="mb-4">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Steps ({steps.length})
        </span>
        <div className="mt-2 space-y-1">
          {steps.map((step, index) => {
            const isOpen = expandedSteps.has(index);
            const config =
              STEP_TYPE_CONFIG[step.step_type] ||
              STEP_TYPE_CONFIG.agent_action;

            return (
              <div
                key={index}
                className="rounded-sm border border-border bg-background"
              >
                <button
                  onClick={() => toggleStep(index)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent/50 transition-colors"
                >
                  {isOpen ? (
                    <ChevronDown size={14} className="shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight size={14} className="shrink-0 text-muted-foreground" />
                  )}
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {index + 1}.
                  </span>
                  <StepTypeIcon type={step.step_type} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {mode === "edit" ? (
                      <input
                        type="text"
                        value={editedSteps[index]?.title ?? step.title}
                        onChange={(e) => {
                          e.stopPropagation();
                          updateStep(index, { title: e.target.value });
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full bg-transparent text-sm font-medium text-foreground outline-none border-b border-border focus:border-primary"
                        disabled={isLoading}
                      />
                    ) : (
                      step.title
                    )}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {config.label}
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-border px-3 py-2 space-y-2">
                    {mode === "edit" ? (
                      <>
                        <div>
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Type
                          </label>
                          <select
                            value={editedSteps[index]?.step_type ?? step.step_type}
                            onChange={(e) =>
                              updateStep(index, {
                                step_type: e.target.value as PlanStepType,
                              })
                            }
                            className="rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground"
                            disabled={isLoading}
                          >
                            <option value="agent_action">Agent Action</option>
                            <option value="automation">Automation</option>
                            <option value="user_action">User Action</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Description
                          </label>
                          <Textarea
                            value={editedSteps[index]?.description ?? step.description}
                            onChange={(e) =>
                              updateStep(index, { description: e.target.value })
                            }
                            className="text-xs"
                            rows={2}
                            disabled={isLoading}
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Rationale
                          </label>
                          <Textarea
                            value={editedSteps[index]?.rationale ?? step.rationale}
                            onChange={(e) =>
                              updateStep(index, { rationale: e.target.value })
                            }
                            className="text-xs"
                            rows={2}
                            disabled={isLoading}
                          />
                        </div>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => moveStep(index, -1)}
                            disabled={index === 0 || isLoading}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowUp size={12} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => moveStep(index, 1)}
                            disabled={index === editedSteps.length - 1 || isLoading}
                            className="h-7 w-7 p-0"
                          >
                            <ArrowDown size={12} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeStep(index)}
                            disabled={isLoading}
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                          >
                            <Trash2 size={12} />
                          </Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-foreground">
                          {step.description}
                        </p>
                        <div>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Rationale
                          </span>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {step.rationale}
                          </p>
                        </div>
                        {(step.refs?.length ?? 0) > 0 && (
                          <div>
                            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                              References
                            </span>
                            <div className="mt-0.5 space-y-0.5">
                              {step.refs!.map((artifact, i) => (
                                <p
                                  key={i}
                                  className="font-mono text-xs text-primary"
                                >
                                  {artifact}
                                </p>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {mode === "edit" && !readOnly && (
          <Button
            variant="outline"
            size="sm"
            onClick={addStep}
            disabled={isLoading}
            className="mt-2"
          >
            <Plus size={12} />
            Add Step
          </Button>
        )}
      </div>

      {!readOnly && (
        <>
          {/* Rejection feedback */}
          {mode === "reject" && (
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Feedback
              </label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Explain what should be changed..."
                className="text-sm"
                rows={3}
                disabled={isLoading}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {mode === "edit" ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMode("view");
                    setEditedSteps(JSON.parse(JSON.stringify(plan.steps)));
                  }}
                  disabled={isLoading}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveEdit}
                  disabled={isLoading}
                  className="bg-green-600 text-white hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-700"
                >
                  <Check size={14} />
                  {isLoading ? "Saving..." : "Save & Approve"}
                </Button>
              </>
            ) : mode === "reject" ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMode("view");
                    setFeedback("");
                  }}
                  disabled={isLoading}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleReject}
                  disabled={!feedback.trim() || isLoading}
                >
                  {isLoading ? "Rejecting..." : "Submit Rejection"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReject}
                  disabled={isLoading}
                  className="text-destructive hover:bg-destructive/10"
                >
                  <X size={14} />
                  Reject
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMode("edit")}
                  disabled={isLoading}
                >
                  <Pencil size={14} />
                  Edit Plan
                </Button>
                <Button
                  size="sm"
                  onClick={handleApprove}
                  disabled={isLoading}
                  className="bg-green-600 text-white hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-700"
                >
                  <Check size={14} />
                  {isLoading ? "Approving..." : "Approve"}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
