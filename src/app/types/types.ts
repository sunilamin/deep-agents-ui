export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  result?: string;
  status: "pending" | "completed" | "error" | "interrupted";
}

export interface SubAgent {
  id: string;
  name: string;
  subAgentName: string;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  status: "pending" | "active" | "completed" | "error";
}

export interface FileItem {
  path: string;
  content: string;
}

export interface TodoItem {
  id: string;
  content: string;
  status: "pending" | "in_progress" | "completed";
  updatedAt?: Date;
}

export interface Thread {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InterruptData {
  value: any;
  ns?: string[];
  scope?: string;
}

export interface ActionRequest {
  name: string;
  args: Record<string, unknown>;
  description?: string;
}

export interface ReviewConfig {
  actionName: string;
  allowedDecisions?: string[];
}

export interface ToolApprovalInterruptData {
  action_requests: ActionRequest[];
  review_configs?: ReviewConfig[];
}

// === Action Plan types ===

export type PlanStepType = "agent_action" | "automation" | "user_action";

export type PlanStepStatus = "pending" | "in_progress" | "completed" | "skipped";

export interface PlanStep {
  step_number: number;
  step_type: PlanStepType;
  title: string;
  description: string;
  rationale: string;
  artifacts?: string[];
  automation_name?: string;
  status: PlanStepStatus;
  result?: string;
}

export interface ActionPlan {
  objective: string;
  classification: string;
  confidence: string;
  steps: PlanStep[];
  is_approved: boolean;
  revision_number: number;
}

// === KB Article types ===

export type KBArticleCategory =
  | "detection_tuning"
  | "coverage_gap"
  | "process_improvement"
  | "new_detection_rule"
  | "threat_intelligence"
  | "playbook_update";

export interface KBArticle {
  title: string;
  category: KBArticleCategory;
  content: string;
  related_detections?: string[];
  priority?: string;
}
