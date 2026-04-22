"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { User, Check, SkipForward, Paperclip } from "lucide-react";

interface UserActionCardProps {
  action: string;
  refs: string[];
  onResume: (value: any) => void;
  isLoading?: boolean;
  username?: string;
  readOnly?: boolean;
}

export function UserActionCard({
  action,
  refs,
  onResume,
  isLoading,
  username,
  readOnly,
}: UserActionCardProps) {
  const [notes, setNotes] = useState("");
  const [showSkip, setShowSkip] = useState(false);
  const [skipReason, setSkipReason] = useState("");

  const handleComplete = () => {
    onResume({
      status: "completed",
      notes: notes.trim() || undefined,
      username,
    });
  };

  const handleSkip = () => {
    if (showSkip) {
      onResume({
        status: "skipped",
        reason: skipReason.trim(),
        username,
      });
    } else {
      setShowSkip(true);
    }
  };

  return (
    <div className="w-full rounded-md border border-border bg-muted/30 p-4">
      {/* Header */}
      <div className="mb-3 flex items-center gap-2 text-foreground">
        <User size={16} className="text-blue-600 dark:text-blue-400" />
        <span className="text-xs font-semibold uppercase tracking-wider">
          Action Required
        </span>
      </div>

      {/* Action title */}
      <p className="mb-3 text-sm font-medium text-foreground">{action}</p>

      {/* Refs */}
      {refs && refs.length > 0 && (
        <div className="mb-4">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Related Artifacts
          </span>
          <div className="mt-1.5 space-y-1">
            {refs.map((artifact, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Paperclip size={12} className="shrink-0 text-muted-foreground" />
                <span className="font-mono text-xs text-primary">{artifact}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!readOnly && (
        <>
          {/* Skip reason */}
          {showSkip ? (
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Reason for skipping
              </label>
              <Textarea
                value={skipReason}
                onChange={(e) => setSkipReason(e.target.value)}
                placeholder="Explain why this step is being skipped..."
                className="text-sm"
                rows={2}
                disabled={isLoading}
              />
            </div>
          ) : (
            /* Notes */
            <div className="mb-4">
              <label className="mb-1.5 block text-xs font-medium text-foreground">
                Notes (optional)
              </label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes about what was done..."
                className="text-sm"
                rows={2}
                disabled={isLoading}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {showSkip ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowSkip(false);
                    setSkipReason("");
                  }}
                  disabled={isLoading}
                >
                  Cancel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSkip}
                  disabled={!skipReason.trim() || isLoading}
                >
                  <SkipForward size={14} />
                  {isLoading ? "Skipping..." : "Confirm Skip"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSkip}
                  disabled={isLoading}
                >
                  <SkipForward size={14} />
                  Skip
                </Button>
                <Button
                  size="sm"
                  onClick={handleComplete}
                  disabled={isLoading}
                  className="bg-green-600 text-white hover:bg-green-700 dark:bg-green-600 dark:hover:bg-green-700"
                >
                  <Check size={14} />
                  {isLoading ? "Completing..." : "Mark Complete"}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
