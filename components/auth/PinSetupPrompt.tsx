"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setupOrUpdatePin } from "@/src/lib/auth-client";

export function PinSetupPrompt({
  open,
  onCompleted,
}: {
  open: boolean;
  onCompleted: () => void;
}) {
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Le code PIN doit contenir entre 4 et 6 chiffres.");
      return;
    }
    if (pin !== confirmPin) {
      setError("Les deux codes PIN ne correspondent pas.");
      return;
    }
    setSaving(true);
    try {
      await setupOrUpdatePin(pin);
      toast.success("Code PIN enregistré pour le déverrouillage hors ligne.");
      onCompleted();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="[&>button]:hidden">
        <DialogHeader>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <DialogTitle className="mt-2">
            Définir votre code PIN hors ligne
          </DialogTitle>
          <DialogDescription>
            Ce code (4 à 6 chiffres) permet de déverrouiller l'application instantanément sur cet appareil, même sans connexion internet.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="setup-pin">Code PIN (4 à 6 chiffres)</Label>
            <Input
              id="setup-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Ex. 4589"
              className="font-mono text-lg tracking-widest"
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="setup-pin-confirm">Confirmer le code PIN</Label>
            <Input
              id="setup-pin-confirm"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
              placeholder="Répétez le code"
              className="font-mono text-lg tracking-widest"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? "Enregistrement..." : "Activer le déverrouillage PIN"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
