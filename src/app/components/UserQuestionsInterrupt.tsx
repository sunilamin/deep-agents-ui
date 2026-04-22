"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Question {
  question: string;
  choices: string[];
}

interface UserQuestionsInterruptProps {
  questions: Question[];
  onResume: (value: any) => void;
  isLoading?: boolean;
  username?: string;
  readOnly?: boolean;
}

export function UserQuestionsInterrupt({
  questions,
  onResume,
  isLoading,
  username,
  readOnly,
}: UserQuestionsInterruptProps) {
  const [selections, setSelections] = useState<(string | null)[]>(() =>
    new Array(questions.length).fill(null)
  );
  const [freeText, setFreeText] = useState<string[]>(() =>
    new Array(questions.length).fill("")
  );
  const [usingFreeText, setUsingFreeText] = useState<boolean[]>(() =>
    new Array(questions.length).fill(false)
  );

  const canSubmit = selections.some(
    (s, i) => s !== null || freeText[i].trim() !== ""
  );

  const [comment, setComment] = useState("");

  const handleSubmit = () => {
    const answers = questions.map((_, i) => {
      if (usingFreeText[i] && freeText[i].trim()) return freeText[i].trim();
      return selections[i] ?? "";
    });
    onResume({
      answers,
      comment: comment.trim() || undefined,
      username,
    });
  };

  const selectChoice = (index: number, choice: string) => {
    setSelections((prev) => {
      const next = [...prev];
      next[index] = choice;
      return next;
    });
    setUsingFreeText((prev) => {
      const next = [...prev];
      next[index] = false;
      return next;
    });
  };

  const switchToFreeText = (index: number) => {
    setUsingFreeText((prev) => {
      const next = [...prev];
      next[index] = true;
      return next;
    });
    setSelections((prev) => {
      const next = [...prev];
      next[index] = null;
      return next;
    });
  };

  const updateFreeText = (index: number, value: string) => {
    setFreeText((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  return (
    <div className="w-full rounded-md border border-border bg-muted/30 p-4">
      {/* Header */}
      <div className="mb-3 flex items-center gap-2 text-foreground">
        <HelpCircle
          size={16}
          className="text-blue-600 dark:text-blue-400"
        />
        <span className="text-xs font-semibold uppercase tracking-wider">
          Questions from Agent
        </span>
      </div>

      {/* Questions */}
      <div className={cn(readOnly ? "" : "mb-4", "space-y-4")}>
        {questions.map((q, index) => (
          <div key={index}>
            <label className="mb-2 block text-sm font-medium text-foreground">
              {index + 1}. {q.question}
            </label>
            {readOnly ? (
              <div className="flex flex-wrap gap-2">
                {q.choices.map((choice) => (
                  <span
                    key={choice}
                    className="rounded-md border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                  >
                    {choice}
                  </span>
                ))}
              </div>
            ) : !usingFreeText[index] ? (
              <div className="flex flex-wrap gap-2">
                {q.choices.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    disabled={isLoading}
                    onClick={() => selectChoice(index, choice)}
                    className={cn(
                      "rounded-md border px-3 py-1.5 text-sm transition-colors",
                      selections[index] === choice
                        ? "border-blue-600 bg-blue-600/10 text-blue-700 dark:border-blue-400 dark:bg-blue-400/10 dark:text-blue-300"
                        : "border-border bg-background text-foreground hover:bg-muted"
                    )}
                  >
                    {choice}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => switchToFreeText(index)}
                  className="rounded-md border border-dashed border-border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted"
                >
                  Other…
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Textarea
                  value={freeText[index]}
                  onChange={(e) => updateFreeText(index, e.target.value)}
                  placeholder="Type your answer..."
                  className="text-sm"
                  rows={2}
                  disabled={isLoading}
                  autoFocus
                />
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setUsingFreeText((prev) => {
                      const next = [...prev];
                      next[index] = false;
                      return next;
                    });
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  ← Back to choices
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {!readOnly && (
        <>
          {/* Additional comment */}
          <div className="mb-4">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Additional context (optional)
            </label>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Any additional context for the agent..."
              className="text-sm"
              rows={2}
              disabled={isLoading}
            />
          </div>

          {/* Submit */}
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={!canSubmit || isLoading}
              className="bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              {isLoading ? "Submitting..." : "Submit Answers"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
