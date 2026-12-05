"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bike, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DECLARATION_STATUT_LABELS,
  PAGE_SIZE,
  type DeclarationStatut,
  type DriverPermission,
} from "@/src/lib/espace";
import { formatDateFR, formatFCFA } from "@/src/lib/finance";
import { FONDS_TYPE_LABELS, type FondsMouvementType } from "@/src/lib/types";

const CURRENCY = "FCFA";

interface Me {
  nom: string;
  telephone: string;
  versementJournalier: number;
  permissions: DriverPermission[];
  mustChangePassword: boolean;
  moto: { plaque: string; marque: string; modele: string } | null;
}

type TabKey = "declarations" | "recettes" | "paiements" | "fonds";

const STATUT_STYLE: Record<DeclarationStatut, string> = {
  en_attente: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  valide: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  refuse: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

function heure(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Brazzaville",
  }).format(new Date(iso));
}

function moisLabel(mois: string): string {
  const [y, m] = mois.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1))
  );
}

/* ------------------------------------------------------------------ */
/* Liste paginée (pagination par 10 gérée côté serveur)                */
/* ------------------------------------------------------------------ */
function PagedList<T extends { id: string }>({
  url,
  reloadKey,
  empty,
  header,
  render,
  onUnauthorized,
}: {
  url: string;
  reloadKey: number;
  empty: string;
  header?: (extra: Record<string, number>) => React.ReactNode;
  render: (item: T) => React.ReactNode;
  onUnauthorized: () => void;
}) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const [extra, setExtra] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setError(null);
    void (async () => {
      try {
        const res = await fetch(`${url}?page=${page}`, { cache: "no-store" });
        if (res.status === 401) return onUnauthorized();
        if (!res.ok) {
          if (active) setError("Impossible de charger la liste.");
          return;
        }
        const data = (await res.json()) as { items: T[]; total: number } & Record<string, number>;
        if (!active) return;
        setItems(data.items);
        setTotal(data.total);
        setExtra({ solde: data.solde, totalMois: data.totalMois });
      } catch {
        if (active) setError("Pas de connexion internet.");
      }
    })();
    return () => {
      active = false;
    };
  }, [url, page, reloadKey, onUnauthorized]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {header?.(extra)}
      {error ? (
        <p role="alert" className="p-5 text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : items === null ? (
        <p className="p-5 text-sm text-slate-500">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">{empty}</p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((it) => (
            <div key={it.id} className="px-4 py-3">
              {render(it)}
            </div>
          ))}
        </div>
      )}
      <Pagination
        page={page}
        pageCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        onPageChange={setPage}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Changement de mot de passe (obligatoire au premier accès)           */
/* ------------------------------------------------------------------ */
function ChangePassword({ onDone }: { onDone: () => void }) {
  const [actuel, setActuel] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    if (nouveau !== confirm) return setError("Les deux mots de passe ne sont pas identiques.");
    setBusy(true);
    try {
      const res = await fetch("/api/espace/mot-de-passe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actuel, nouveau }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setError(body.error ?? "Changement impossible.");
      toast.success("Mot de passe modifié");
      onDone();
    } catch {
      setError("Pas de connexion internet.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
    >
      <div>
        <h2 className="text-lg font-semibold">Choisissez votre mot de passe</h2>
        <p className="text-sm text-slate-500">
          Le mot de passe provisoire doit être remplacé avant de continuer.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-old">Mot de passe provisoire</Label>
        <Input id="pw-old" type="password" autoComplete="current-password" value={actuel}
          onChange={(e) => setActuel(e.target.value)} className="h-12 text-base" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-new">Nouveau mot de passe (8 caractères minimum)</Label>
        <Input id="pw-new" type="password" autoComplete="new-password" value={nouveau}
          onChange={(e) => setNouveau(e.target.value)} className="h-12 text-base" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw-conf">Confirmer</Label>
        <Input id="pw-conf" type="password" autoComplete="new-password" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} className="h-12 text-base" />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" className="h-12 w-full text-base" disabled={busy || !actuel || nouveau.length < 8}>
        {busy ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Page principale                                                     */
/* ------------------------------------------------------------------ */
export default function EspaceChauffeurPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("declarations");
  const [reloadKey, setReloadKey] = useState(0);

  const [montantStr, setMontantStr] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const goLogin = useCallback(() => router.replace("/connexion"), [router]);

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/espace/me", { cache: "no-store" });
      if (res.status === 401) return goLogin();
      if (!res.ok) return setLoadError("Le service est momentanément indisponible.");
      setMe((await res.json()) as Me);
      setLoadError(null);
    } catch {
      setLoadError("Pas de connexion internet.");
    }
  }, [goLogin]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const logout = async () => {
    await fetch("/api/espace/logout", { method: "POST" }).catch(() => undefined);
    goLogin();
  };

  const montant = parseInt(montantStr.replace(/\D/g, "") || "0", 10);

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch("/api/espace/declarations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ montant, note: note.trim() || null }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) return goLogin();
      if (!res.ok) {
        setSendError(body.error ?? "Envoi impossible.");
        setConfirming(false);
        return;
      }
      toast.success("Versement déclaré. Votre responsable va le confirmer.");
      setMontantStr("");
      setNote("");
      setConfirming(false);
      setTab("declarations");
      setReloadKey((k) => k + 1);
    } catch {
      setSendError("Pas de connexion internet. Rien n'a été envoyé : réessayez.");
      setConfirming(false);
    } finally {
      setSending(false);
    }
  };

  if (loadError && !me) {
    return (
      <div className="pt-16 text-center space-y-4">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
        <Button type="button" onClick={() => void loadMe()}>Réessayer</Button>
      </div>
    );
  }
  if (!me) return <p className="pt-16 text-center text-sm text-slate-500">Chargement…</p>;

  if (me.mustChangePassword) {
    return (
      <div className="pt-8">
        <ChangePassword onDone={() => void loadMe()} />
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "declarations", label: "Mes versements" },
    ...(me.permissions.includes("voir_recettes") ? [{ key: "recettes" as const, label: "Recettes" }] : []),
    ...(me.permissions.includes("voir_paiements") ? [{ key: "paiements" as const, label: "Paiements" }] : []),
    ...(me.permissions.includes("voir_fonds") ? [{ key: "fonds" as const, label: "Fonds" }] : []),
  ];

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Bonjour {me.nom}</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500">
            <Bike className="h-4 w-4" aria-hidden="true" />
            {me.moto ? (
              <span>
                <span className="font-mono">{me.moto.plaque}</span> · {me.moto.marque} {me.moto.modele}
              </span>
            ) : (
              <span>Aucune moto affectée pour le moment</span>
            )}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void logout()}>
          <LogOut className="h-4 w-4" />
          <span>Sortir</span>
        </Button>
      </header>

      <section className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div>
          <h2 className="text-base font-semibold">Déclarer un versement</h2>
          <p className="text-xs text-slate-500">
            Versement attendu par jour : {formatFCFA(me.versementJournalier, CURRENCY)}. La date et l&apos;heure sont
            enregistrées automatiquement.
          </p>
        </div>

        {!confirming ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="decl-montant">Montant versé ({CURRENCY})</Label>
              <Input
                id="decl-montant"
                inputMode="numeric"
                value={montantStr ? montant.toLocaleString("fr-FR") : ""}
                onChange={(e) => setMontantStr(e.target.value.replace(/\D/g, ""))}
                placeholder="3 000"
                className="h-14 font-mono text-2xl"
              />
            </div>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
              placeholder="Note (optionnelle)" className="h-12 text-base" />
            {sendError && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{sendError}</p>}
            <Button type="button" className="h-12 w-full text-base" disabled={montant < 100}
              onClick={() => { setSendError(null); setConfirming(true); }}>
              Continuer
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-4 text-sm">
              Confirmez : vous avez remis <strong className="font-mono">{formatFCFA(montant, CURRENCY)}</strong> à
              votre responsable. Il devra le valider avant que ce soit comptabilisé.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" className="h-12" disabled={sending}
                onClick={() => setConfirming(false)}>
                Corriger
              </Button>
              <Button type="button" className="h-12" disabled={sending} onClick={() => void send()}>
                {sending ? "Envoi..." : "Oui, j'ai versé"}
              </Button>
            </div>
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Button key={t.key} type="button" size="sm" variant={tab === t.key ? "default" : "outline"}
            onClick={() => setTab(t.key)}>
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "declarations" && (
        <PagedList<{ id: string; montant: number; montantRecu: number | null; date: string; declaredAt: string; note: string | null; statut: DeclarationStatut; motif: string | null }>
          url="/api/espace/declarations"
          reloadKey={reloadKey}
          empty="Aucun versement déclaré pour l'instant."
          onUnauthorized={goLogin}
          render={(d) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {formatDateFR(d.date)} · {heure(d.declaredAt)}
                </div>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUT_STYLE[d.statut]}`}>
                  {DECLARATION_STATUT_LABELS[d.statut]}
                </span>
                {d.statut === "refuse" && d.motif && (
                  <div className="mt-1 text-xs text-red-600 dark:text-red-400">Motif : {d.motif}</div>
                )}
                {d.note && <div className="mt-1 text-xs text-slate-500">{d.note}</div>}
              </div>
              <div className="text-right font-mono">
                <div className="font-semibold">{formatFCFA(d.montant, CURRENCY)}</div>
                {d.statut === "valide" && d.montantRecu !== null && d.montantRecu !== d.montant && (
                  <div className="text-xs text-slate-500">reçu : {formatFCFA(d.montantRecu, CURRENCY)}</div>
                )}
              </div>
            </div>
          )}
        />
      )}

      {tab === "recettes" && (
        <PagedList<{ id: string; date: string; montantVerse: number; montantAttendu: number }>
          url="/api/espace/recettes"
          reloadKey={reloadKey}
          empty="Aucune recette enregistrée."
          onUnauthorized={goLogin}
          header={(x) => (
            <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-3 text-sm">
              Total du mois : <strong className="font-mono">{formatFCFA(x.totalMois ?? 0, CURRENCY)}</strong>
            </div>
          )}
          render={(r) => (
            <div className="flex items-center justify-between text-sm">
              <span>{formatDateFR(r.date)}</span>
              <span className="font-mono font-semibold">{formatFCFA(r.montantVerse, CURRENCY)}</span>
            </div>
          )}
        />
      )}

      {tab === "paiements" && (
        <PagedList<{ id: string; mois: string; baseRecette: number; pourcentage: number; montant: number; datePaiement: string }>
          url="/api/espace/paiements"
          reloadKey={reloadKey}
          empty="Aucun paiement enregistré."
          onUnauthorized={goLogin}
          render={(p) => (
            <div className="flex items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-medium capitalize">{moisLabel(p.mois)} · {p.pourcentage} %</div>
                <div className="text-xs text-slate-500">
                  Payé le {formatDateFR(p.datePaiement)} · sur {formatFCFA(p.baseRecette, CURRENCY)}
                </div>
              </div>
              <span className="font-mono font-semibold">{formatFCFA(p.montant, CURRENCY)}</span>
            </div>
          )}
        />
      )}

      {tab === "fonds" && (
        <PagedList<{ id: string; type: FondsMouvementType; montant: number; date: string; note: string | null }>
          url="/api/espace/fonds"
          reloadKey={reloadKey}
          empty="Aucun mouvement."
          onUnauthorized={goLogin}
          header={(x) => (
            <div className="border-b border-slate-100 dark:border-slate-800 px-4 py-3 text-sm">
              Solde du fonds : <strong className="font-mono">{formatFCFA(x.solde ?? 0, CURRENCY)}</strong>
            </div>
          )}
          render={(m) => (
            <div className="flex items-center justify-between gap-3 text-sm">
              <div>
                <div className="font-medium">{FONDS_TYPE_LABELS[m.type]}</div>
                <div className="text-xs text-slate-500">{formatDateFR(m.date)}{m.note ? ` · ${m.note}` : ""}</div>
              </div>
              <span className="font-mono font-semibold">
                {m.type === "dotation" ? "+" : "-"}{formatFCFA(m.montant, CURRENCY)}
              </span>
            </div>
          )}
        />
      )}
    </div>
  );
}
