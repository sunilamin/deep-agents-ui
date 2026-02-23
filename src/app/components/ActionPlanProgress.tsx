"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Loader2,
  SkipForward,
  ChevronDown,
  ChevronRight,
  User,
  Bot,
  BoltIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActionPlan, PlanStep, PlanStepType } from "@/app/types/types";

interface ActionPlanProgressProps {
  plan: ActionPlan;
}

const STEP_TYPE_ICON: Record<PlanStepType, typeof User> = {
  user_action: User,
  agent_action: Bot,
  automation: BoltIcon,
};

function StepStatusIcon({ status }: { status: PlanStep["status"] }) {
  switch (status) {
    case "completed":
      return (
        <CheckCircle2
          size={14}
          className="shrink-0 text-green-600 dark:text-green-400"
        />
      );
    case "in_progress":
      return (
        <Loader2
          size={14}
          className="shrink-0 animate-spin text-blue-600 dark:text-blue-400"
        />
      );
    case "skipped":
      return (
        <SkipForward
          size={14}
          className="shrink-0 text-muted-foreground"
        />
      );
    default:
      return (
        <Circle
          size={14}
          className="shrink-0 text-muted-foreground/40"
        />
      );
  }
}

export function ActionPlanProgress({ plan }: ActionPlanProgressProps) {
  const [expandedSteps, setExpandedSteps] = useState<Set<number>>(new Set());

  const completedCount = plan.steps.filter(
    (s) => s.status === "completed"
  ).length;
  const skippedCount = plan.steps.filter(
    (s) => s.status === "skipped"
  ).length;
  const doneCount = completedCount + skippedCount;

  const toggleStep = (index: number) => {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Action Plan Progress
        </span>
        <span className="text-xs text-muted-foreground">
          {doneCount}/{plan.steps.length} steps
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-green-600 transition-all duration-300 dark:bg-green-500"
          style={{
            width: `${plan.steps.length > 0 ? (doneCount / plan.steps.length) * 100 : 0}%`,
          }}
        />
      </div>

      {/* Steps */}
      <div className="space-y-0.5">
        {plan.steps.map((step, index) => {
          const isOpen = expandedSteps.has(index);
          const hasResult = !!step.result;
          const TypeIcon = STEP_TYPE_ICON[step.step_type] || Bot;
          const isClickable =
            hasResult || step.status === "completed" || step.status === "skipped";

          return (
            <div key={index}>
              <button
                onClick={() => isClickable && toggleStep(index)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left transition-colors",
                  isClickable && "hover:bg-accent/50 cursor-pointer",
                  !isClickable && "cursor-default",
                  step.status === "in_progress" && "bg-blue-50 dark:bg-blue-950/20"
                )}
              >
                <StepStatusIcon status={step.status} />
                <span className="shrink-0 text-[10px] text-muted-foreground">
                  {index + 1}.
                </span>
                <TypeIcon
                  size={12}
                  className="shrink-0 text-muted-foreground"
                />
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-xs",
                    step.status === "completed" &&
                      "text-muted-foreground line-through",
                    step.status === "skipped" &&
                      "text-muted-foreground line-through",
                    step.status === "in_progress" && "font-medium text-foreground",
                    step.status === "pending" && "text-foreground"
                  )}
                >
                  {step.title}
                </span>
                {isClickable && (
                  isOpen ? (
                    <ChevronDown size={12} className="shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight size={12} className="shrink-0 text-muted-foreground" />
                  )
                )}
              </button>

              {isOpen && step.result && (
                <div className="ml-7 mr-2 mb-1 rounded-sm bg-muted/30 px-2 py-1.5">
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                    {step.result}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
