"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  BookOpen,
  Check,
  X,
  Pencil,
  Trash2,
  Plus,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MarkdownContent } from "@/app/components/MarkdownContent";
import type { Recommendation, KBArticleCategory } from "@/app/types/types";

interface CloseCaseCardProps {
  recommendations: Recommendation[];
  onResume: (value: any) => void;
  isLoading?: boolean;
  username?: string;
  readOnly?: boolean;
}

const CATEGORY_CONFIG: Record<
  KBArticleCategory,
  { label: string; color: string }
> = {
  detection_tuning: {
    label: "Detection Tuning",
    color: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
  },
  coverage_gap: {
    label: "Coverage Gap",
    color:
      "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  },
  process_improvement: {
    label: "Process Improvement",
    color:
      "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300",
  },
  new_detection_rule: {
    label: "New Detection Rule",
    color:
      "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  },
  threat_intelligence: {
    label: "Threat Intelligence",
    color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  },
  playbook_update: {
    label: "Playbook Update",
    color: "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300",
  },
};

const PRIORITY_CONFIG: Record<string, string> = {
  critical:
    "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  important:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  optional:
    "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};

const ALL_CATEGORIES: KBArticleCategory[] = [
  "detection_tuning",
  "coverage_gap",
  "process_improvement",
  "new_detection_rule",
  "threat_intelligence",
  "playbook_update",
];

function emptyRecommendation(): Recommendation {
  return {
    title: "",
    category: "detection_tuning",
    content: "",
    related_detections: [],
    priority: "optional",
  };
}

export function CloseCaseCard({
  recommendations: initialRecommendations,
  onResume,
  isLoading,
  username,
  readOnly,
}: CloseCaseCardProps) {
  const [articles, setArticles] = useState<Recommendation[]>(() =>
    JSON.parse(JSON.stringify(initialRecommendations))
  );
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [expandedArticles, setExpandedArticles] = useState<Set<number>>(
    () => new Set(articles.map((_, i) => i))
  );
  const [mode, setMode] = useState<"view" | "reject">("view");
  const [feedback, setFeedback] = useState("");

  const toggleArticle = (index: number) => {
    setExpandedArticles((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const updateArticle = (index: number, updates: Partial<Recommendation>) => {
    setArticles((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const removeArticle = (index: number) => {
    setArticles((prev) => prev.filter((_, i) => i !== index));
    setEditingIndex(null);
    setExpandedArticles((prev) => {
      const next = new Set<number>();
      for (const v of prev) {
        if (v < index) next.add(v);
        else if (v > index) next.add(v - 1);
      }
      return next;
    });
  };

  const addArticle = () => {
    const newIndex = articles.length;
    setArticles((prev) => [...prev, emptyRecommendation()]);
    setEditingIndex(newIndex);
    setExpandedArticles((prev) => new Set([...prev, newIndex]));
  };

  const handleApprove = () => {
    onResume({ action: "approved", recommendations: articles, username });
  };

  const handleReject = () => {
    if (mode === "reject") {
      onResume({ action: "rejected", feedback: feedback.trim(), username });
    } else {
      setMode("reject");
    }
  };

  return (
    <div className="w-full rounded-md border border-border bg-muted/30 p-4">
      {/* Header */}
      <div className="mb-3 flex items-center gap-2 text-foreground">
        <BookOpen size={16} className="text-indigo-600 dark:text-indigo-400" />
        <span className="text-xs font-semibold uppercase tracking-wider">
          Close Case — Review Recommendations
        </span>
      </div>

      {/* Articles */}
      <div className="mb-4 space-y-2">
        {articles.map((article, index) => {
          const isOpen = expandedArticles.has(index);
          const isEditing = editingIndex === index;
          const catConfig =
            CATEGORY_CONFIG[article.category] ||
            CATEGORY_CONFIG.detection_tuning;
          const priorityClass = article.priority
            ? PRIORITY_CONFIG[article.priority] || PRIORITY_CONFIG.optional
            : null;

          return (
            <div
              key={index}
              className="rounded-sm border border-border bg-background"
            >
              {/* Article header */}
              <button
                onClick={() => toggleArticle(index)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent/50 transition-colors"
              >
                {isOpen ? (
                  <ChevronDown
                    size={14}
                    className="shrink-0 text-muted-foreground"
                  />
                ) : (
                  <ChevronRight
                    size={14}
                    className="shrink-0 text-muted-foreground"
                  />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {article.title || "Untitled Recommendation"}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium",
                    catConfig.color
                  )}
                >
                  {catConfig.label}
                </span>
                {priorityClass && (
                  <span
                    className={cn(
                      "shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium",
                      priorityClass
                    )}
                  >
                    {article.priority}
                  </span>
                )}
              </button>

              {/* Article body */}
              {isOpen && (
                <div className="border-t border-border px-3 py-2 space-y-2">
                  {isEditing ? (
                    <>
                      <div>
                        <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                          Title
                        </label>
                        <input
                          type="text"
                          value={article.title}
                          onChange={(e) =>
                            updateArticle(index, { title: e.target.value })
                          }
                          className="w-full rounded-sm border border-border bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-primary"
                          disabled={isLoading}
                        />
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Category
                          </label>
                          <select
                            value={article.category}
                            onChange={(e) =>
                              updateArticle(index, {
                                category: e.target.value as KBArticleCategory,
                              })
                            }
                            className="w-full rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground"
                            disabled={isLoading}
                          >
                            {ALL_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {CATEGORY_CONFIG[cat].label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex-1">
                          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Priority
                          </label>
                          <select
                            value={article.priority || "optional"}
                            onChange={(e) =>
                              updateArticle(index, { priority: e.target.value as Recommendation["priority"] })
                            }
                            className="w-full rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground"
                            disabled={isLoading}
                          >
                            <option value="critical">Critical</option>
                            <option value="important">Important</option>
                            <option value="optional">Optional</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                          Content (Markdown)
                        </label>
                        <Textarea
                          value={article.content}
                          onChange={(e) =>
                            updateArticle(index, { content: e.target.value })
                          }
                          className="font-mono text-xs"
                          rows={6}
                          disabled={isLoading}
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingIndex(null)}
                        disabled={isLoading}
                      >
                        Done Editing
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="text-sm text-foreground">
                        <MarkdownContent content={article.content} />
                      </div>
                      {(article.related_detections?.length ?? 0) > 0 && (
                        <div>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                            Related Detections
                          </span>
                          <div className="mt-0.5 space-y-0.5">
                            {article.related_detections!.map((det, i) => (
                              <p
                                key={i}
                                className="font-mono text-xs text-primary"
                              >
                                {det}
                              </p>
                            ))}
                          </div>
                        </div>
                      )}
                      {!readOnly && (
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setEditingIndex(index)}
                            disabled={isLoading}
                            className="h-7 px-2 text-xs"
                          >
                            <Pencil size={12} />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeArticle(index)}
                            disabled={isLoading}
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          >
                            <Trash2 size={12} />
                            Remove
                          </Button>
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

      {!readOnly && (
        <>
          {/* Add article */}
          <Button
            variant="outline"
            size="sm"
            onClick={addArticle}
            disabled={isLoading}
            className="mb-4"
          >
            <Plus size={12} />
            Add Recommendation
          </Button>

          {/* Rejection feedback */}
          {mode === "reject" && (
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Feedback
              </label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Explain what changes are needed..."
                className="text-sm"
                rows={3}
                disabled={isLoading}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {mode === "reject" ? (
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
                  size="sm"
                  onClick={handleApprove}
                  disabled={articles.length === 0 || isLoading}
                  className="bg-green-600 text-white hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-700"
                >
                  <Check size={14} />
                  {isLoading ? "Approving..." : "Approve All"}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
