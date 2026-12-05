"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, HandCoins, X } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/shared/Pagination";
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
import {
  DECLARATION_STATUT_LABELS,
  PAGE_SIZE,
  type DeclarationStatut,
} from "@/src/lib/espace";
import { formatDateFR, formatFCFA } from "@/src/lib/finance";
import { useAppSettings } from "@/src/lib/hooks/useFleetData";
import { syncNow } from "@/src/lib/sync";

interface VersementRow {
  id: string;
  chauffeurNom: string;
  motoPlaque: string | null;
  montant: number;
  montantRecu: number | null;
  date: string;
  declaredAt: string;
  note: string | null;
  statut: DeclarationStatut;
  motif: string | null;
}

interface ListResponse {
  page: number;
  total: number;
  pending: number;
  items: VersementRow[];
}

type Filter = DeclarationStatut | "all";

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "en_attente", label: "À valider" },
  { value: "valide", label: "Validés" },
  { value: "refuse", label: "Refusés" },
  { value: "all", label: "Tous" },
];

const STATUT_STYLE: Record<DeclarationStatut, string> = {
  en_attente: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  valide: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  refuse: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

function formatHeure(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Brazzaville",
  }).format(new Date(iso));
}

export default function VersementsPage() {
  const settings = useAppSettings();
  const currency = settings.currency;

  const [filter, setFilter] = useState<Filter>("en_attente");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [validating, setValidating] = useState<VersementRow | null>(null);
  const [montantStr, setMontantStr] = useState("");
  const [refusing, setRefusing] = useState<VersementRow | null>(null);
  const [motif, setMotif] = useState("");
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/versements?statut=${filter}&page=${page}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setError("Session expirée : reconnectez-vous au serveur pour consulter les versements.");
      } else if (!res.ok) {
        setError("Le serveur n'est pas joignable pour le moment.");
      } else {
        setData((await res.json()) as ListResponse);
      }
    } catch {
      setError("Cette page demande une connexion au serveur. Vérifiez votre réseau.");
    } finally {
      setLoading(false);
    }
  }, [filter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const afterDecision = () => {
    window.dispatchEvent(new Event("motoparc-versements-changed"));
    void load();
  };

  const openValidate = (row: VersementRow) => {
    setDialogError(null);
    setMontantStr(String(row.montant));
    setValidating(row);
  };

  const confirmValidate = async () => {
    if (!validating) return;
    const montantRecu = parseInt(montantStr.replace(/\D/g, "") || "0", 10);
    if (montantRecu < 1) {
      setDialogError("Saisissez le montant reçu.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/versements/${validating.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "valider", montantRecu }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; motoPlaque?: string };
      if (!res.ok) {
        setDialogError(body.error ?? "Validation impossible.");
        return;
      }
      toast.success(`Versement validé · recette enregistrée (${body.motoPlaque ?? "moto"})`);
      setValidating(null);
      afterDecision();
      void syncNow(); // récupère la recette créée côté serveur
    } catch {
      setDialogError("Réseau indisponible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const confirmRefuse = async () => {
    if (!refusing) return;
    if (motif.trim().length < 3) {
      setDialogError("Indiquez le motif du refus.");
      return;
    }
    setBusy(true);
    setDialogError(null);
    try {
      const res = await fetch(`/api/admin/versements/${refusing.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refuser", motif: motif.trim() }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDialogError(body.error ?? "Refus impossible.");
        return;
      }
      toast.success("Versement refusé");
      setRefusing(null);
      setMotif("");
      afterDecision();
    } catch {
      setDialogError("Réseau indisponible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Versements déclarés</h2>
        <p className="text-sm text-slate-500">
          Un versement n&apos;est comptabilisé qu&apos;une fois que vous avez confirmé l&apos;avoir reçu.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            type="button"
            size="sm"
            variant={filter === f.value ? "default" : "outline"}
            onClick={() => {
              setFilter(f.value);
              setPage(1);
            }}
          >
            {f.label}
            {f.value === "en_attente" && data && data.pending > 0 ? ` (${data.pending})` : ""}
          </Button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {loading && !data ? (
          <p className="p-6 text-sm text-slate-500">Chargement…</p>
        ) : error ? (
          <p role="alert" className="p-6 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : !data || data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-slate-500">
            <HandCoins className="h-8 w-8" aria-hidden="true" />
            <p className="text-sm">
              {filter === "en_attente"
                ? "Aucun versement en attente. Tout est à jour."
                : "Aucun versement dans cette catégorie."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.items.map((row) => (
              <div key={row.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{row.chauffeurNom}</span>
                    {row.motoPlaque ? (
                      <span className="font-mono text-xs text-slate-500">{row.motoPlaque}</span>
                    ) : (
                      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        Aucune moto affectée
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUT_STYLE[row.statut]}`}
                    >
                      {DECLARATION_STATUT_LABELS[row.statut]}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Déclaré le {formatDateFR(row.date)} à {formatHeure(row.declaredAt)}
                    {row.note ? ` · ${row.note}` : ""}
                  </div>
                  {row.statut === "refuse" && row.motif && (
                    <div className="text-xs text-red-600 dark:text-red-400">Motif : {row.motif}</div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-right font-mono">
                    <div className="font-bold">{formatFCFA(row.montant, currency)}</div>
                    {row.statut === "valide" && row.montantRecu !== null && row.montantRecu !== row.montant && (
                      <div className="text-xs text-slate-500">
                        reçu : {formatFCFA(row.montantRecu, currency)}
                      </div>
                    )}
                  </div>
                  {row.statut === "en_attente" && (
                    <div className="flex gap-2">
                      <Button type="button" size="sm" onClick={() => openValidate(row)}>
                        <Check className="h-4 w-4" />
                        <span>Valider</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setDialogError(null);
                          setMotif("");
                          setRefusing(row);
                        }}
                      >
                        <X className="h-4 w-4" />
                        <span>Refuser</span>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <Pagination page={page} pageCount={pageCount} total={total} onPageChange={setPage} />
      </div>

      <Dialog open={validating !== null} onOpenChange={(o) => !o && setValidating(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer la réception</DialogTitle>
            <DialogDescription>
              {validating?.chauffeurNom} déclare avoir versé{" "}
              {validating ? formatFCFA(validating.montant, currency) : ""}. Avez-vous bien reçu cette somme ?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="montant-recu">Montant réellement reçu ({currency})</Label>
            <Input
              id="montant-recu"
              inputMode="numeric"
              value={montantStr}
              onChange={(e) => setMontantStr(e.target.value.replace(/\D/g, ""))}
              className="font-mono"
            />
            <p className="text-xs text-slate-500">
              Si le montant reçu est différent, corrigez-le : c&apos;est lui qui sera comptabilisé.
            </p>
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {dialogError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setValidating(null)} disabled={busy}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void confirmValidate()} disabled={busy}>
              {busy ? "Validation..." : "Oui, reçu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={refusing !== null} onOpenChange={(o) => !o && setRefusing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refuser ce versement</DialogTitle>
            <DialogDescription>
              Le chauffeur verra le motif. Rien ne sera comptabilisé.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="motif-refus">Motif</Label>
            <Input
              id="motif-refus"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Ex. somme non reçue"
            />
          </div>
          {dialogError && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {dialogError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRefusing(null)} disabled={busy}>
              Annuler
            </Button>
            <Button type="button" onClick={() => void confirmRefuse()} disabled={busy}>
              {busy ? "Envoi..." : "Refuser"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
