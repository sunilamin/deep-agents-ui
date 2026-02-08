"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HelpCircle } from "lucide-react";
import { MarkdownContent } from "@/app/components/MarkdownContent";

interface UserQuestionsInterruptProps {
  context: string;
  questions: string[];
  onResume: (value: any) => void;
  isLoading?: boolean;
}

export function UserQuestionsInterrupt({
  context,
  questions,
  onResume,
  isLoading,
}: UserQuestionsInterruptProps) {
  const [answers, setAnswers] = useState<string[]>(() =>
    new Array(questions.length).fill("")
  );

  const canSubmit = answers.some((a) => a.trim() !== "");

  const handleSubmit = () => {
    onResume({ answers });
  };

  const updateAnswer = (index: number, value: string) => {
    setAnswers((prev) => {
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

      {/* Context card */}
      {context && (
        <div className="mb-4 rounded-sm border border-border bg-background p-3">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Context
          </span>
          <div className="mt-2 text-sm text-foreground">
            <MarkdownContent content={context} />
          </div>
        </div>
      )}

      {/* Questions */}
      <div className="mb-4 space-y-4">
        {questions.map((question, index) => (
          <div key={index}>
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              {index + 1}. {question}
            </label>
            <Textarea
              value={answers[index]}
              onChange={(e) => updateAnswer(index, e.target.value)}
              placeholder="Type your answer..."
              className="text-sm"
              rows={2}
              disabled={isLoading}
            />
          </div>
        ))}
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
    </div>
  );
}
