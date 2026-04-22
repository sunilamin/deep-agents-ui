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

// === Plan types ===

export type PlanStepType = "agent_action" | "automation" | "user_action";

export type PlanStepStatus = "pending" | "in_progress" | "completed" | "skipped";

export interface PlanStep {
  step_number: number;
  step_type: PlanStepType;
  title: string;
  description: string;
  rationale: string;
  refs: string[];
  automation_name?: string;
  status: PlanStepStatus;
  result?: string;
}

export interface Plan {
  objective: string;
  revision_number: number;
  steps: PlanStep[];
}

// === Classification types ===

export type DetectionClassification =
  | "DECISIVE_TRUE_POSITIVE"
  | "LIKELY_TRUE_POSITIVE"
  | "LIKELY_FALSE_POSITIVE"
  | "DECISIVE_FALSE_POSITIVE";

export type ConfidenceLevel = "LOW" | "MEDIUM" | "HIGH";

export interface ConfidenceFactors {
  completeness: ConfidenceLevel;
  threat_intel_quality: ConfidenceLevel;
  narrative_strength: ConfidenceLevel;
  behavioral_coherence: ConfidenceLevel;
}

export interface CaseAnalysis {
  classification: DetectionClassification;
  confidence: ConfidenceFactors;
  statement: string;
}

export type ObservableClassification = "MALICIOUS" | "SUSPICIOUS" | "BENIGN" | "INCONCLUSIVE";

export interface DetectionAnalysis {
  classification: DetectionClassification;
  confidence: ConfidenceFactors;
  narrative: string;
}

export interface ObservableAnalysis {
  classification: ObservableClassification;
  confidence: ConfidenceFactors;
  narrative: string;
}

// === KB Article / Recommendation types ===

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
  priority?: "critical" | "important" | "optional";
}

export type Recommendation = KBArticle;
