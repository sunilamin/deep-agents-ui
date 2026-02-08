"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export interface NewThreadMetadata {
  xdr_env?: string;
  xdr_tenant_uid?: string;
  xdr_chain_id?: string;
  input_dir?: string;
}

interface NewThreadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (metadata: NewThreadMetadata) => void;
}

export function NewThreadDialog({
  open,
  onOpenChange,
  onSubmit,
}: NewThreadDialogProps) {
  const [xdrEnv, setXdrEnv] = useState("");
  const [xdrTenantUid, setXdrTenantUid] = useState("");
  const [xdrChainId, setXdrChainId] = useState("");
  const [inputDir, setInputDir] = useState("evals/examples/blind_eagle");

  useEffect(() => {
    if (open) {
      setXdrEnv("");
      setXdrTenantUid("");
      setXdrChainId("");
      setInputDir("evals/examples/blind_eagle");
    }
  }, [open]);

  const handleSubmit = () => {
    onSubmit({
      ...(xdrEnv ? { xdr_env: xdrEnv } : {}),
      ...(xdrTenantUid ? { xdr_tenant_uid: xdrTenantUid } : {}),
      ...(xdrChainId ? { xdr_chain_id: xdrChainId } : {}),
      ...(inputDir ? { input_dir: inputDir } : {}),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
        <DialogHeader>
          <DialogTitle>New Investigation</DialogTitle>
          <DialogDescription>
            Configure the initial input for the new investigation.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="xdrEnv">XDR Environment</Label>
            <Input
              id="xdrEnv"
              placeholder="e.g. production"
              value={xdrEnv}
              onChange={(e) => setXdrEnv(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="xdrTenantUid">XDR Tenant UID</Label>
            <Input
              id="xdrTenantUid"
              placeholder="e.g. tenant-123"
              value={xdrTenantUid}
              onChange={(e) => setXdrTenantUid(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="xdrChainId">XDR Chain ID</Label>
            <Input
              id="xdrChainId"
              placeholder="e.g. chain-456"
              value={xdrChainId}
              onChange={(e) => setXdrChainId(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="inputDir">
              Input Directory{" "}
              <span className="text-muted-foreground">(Optional)</span>
            </Label>
            <Input
              id="inputDir"
              placeholder="e.g. /path/to/input"
              value={inputDir}
              onChange={(e) => setInputDir(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit}>Create Investigation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
