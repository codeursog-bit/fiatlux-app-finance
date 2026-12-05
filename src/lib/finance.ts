import type {
  Affectation,
  Chauffeur,
  Depense,
  FondsMouvement,
  Moto,
  Panne,
  Recette,
} from "@/src/lib/types";

export function formatFCFA(amount: number, currency = "FCFA"): string {
  const rounded = Math.round(amount || 0);
  const formatted = Math.abs(rounded)
    .toLocaleString("fr-FR")
    .replace(/[\u202f\u00a0]/g, " ");
  const sign = rounded < 0 ? "-" : "";
  return `${sign}${formatted} ${currency}`;
}

export function formatCompactNumber(amount: number): string {
  const rounded = Math.round(amount || 0);
  return rounded.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ");
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysInclusive(startISO: string, endISO: string): number {
  const [sy, sm, sd] = startISO.split("-").map(Number);
  const [ey, em, ed] = endISO.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  if (endMs < startMs) return 0;
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

export function formatDateFR(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function formatDateShortFR(isoDate: string): string {
  if (!isoDate) return "—";
  const parts = isoDate.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(dt);
}

export function getActiveAffectationForMoto(
  motoId: string,
  affectations: Affectation[]
): Affectation | undefined {
  return affectations.find(
    (a) => !a.deletedAt && a.motoId === motoId && a.dateFin === null
  );
}

export function getActiveAffectationForChauffeur(
  chauffeurId: string,
  affectations: Affectation[]
): Affectation | undefined {
  return affectations.find(
    (a) => !a.deletedAt && a.chauffeurId === chauffeurId && a.dateFin === null
  );
}

export function getExpectedDailyForMoto(
  motoId: string,
  affectations: Affectation[],
  chauffeurs: Chauffeur[],
  recettes: Recette[]
): number {
  const activeAff = getActiveAffectationForMoto(motoId, affectations);
  if (activeAff) {
    const chauffeur = chauffeurs.find(
      (c) => !c.deletedAt && c.id === activeAff.chauffeurId
    );
    if (chauffeur) return chauffeur.versementJournalier;
  }
  // Sinon moyenne des montants attendus récents de cette moto
  const motoRecs = recettes.filter((r) => !r.deletedAt && r.motoId === motoId);
  if (motoRecs.length > 0) {
    const sum = motoRecs.reduce((acc, r) => acc + r.montantAttendu, 0);
    return Math.round(sum / motoRecs.length);
  }
  return 0;
}

export function computePanneImmobilisation(
  panne: Panne,
  dailyExpected: number,
  referenceToday = todayISO()
): {
  jours: number;
  manqueAGagner: number;
} {
  const endDate =
    panne.statut === "resolue" && panne.dateFin
      ? panne.dateFin
      : referenceToday;
  const jours = Math.max(1, diffDaysInclusive(panne.dateDebut, endDate));
  return {
    jours,
    manqueAGagner: jours * Math.max(0, dailyExpected),
  };
}

export interface MotoStats {
  motoId: string;
  recettesCumulees: number;
  recettesAttendues: number;
  depensesCumulees: number;
  beneficeNet: number;
  resultatGlobal: number;
  amortissementPct: number;
  joursImmobilisation: number;
  manqueAGagner: number;
  coutPannes: number;
  chauffeurActuel: Chauffeur | null;
  recettesCeMois: number;
}

export function computeMotoStats(
  moto: Moto,
  allRecettes: Recette[],
  allDepenses: Depense[],
  allPannes: Panne[],
  allAffectations: Affectation[],
  allChauffeurs: Chauffeur[],
  referenceToday = todayISO()
): MotoStats {
  const currentMonthPrefix = referenceToday.slice(0, 7);

  const recettes = allRecettes.filter(
    (r) => !r.deletedAt && r.motoId === moto.id
  );
  const depenses = allDepenses.filter(
    (d) => !d.deletedAt && d.motoId === moto.id
  );
  const pannes = allPannes.filter(
    (p) => !p.deletedAt && p.motoId === moto.id
  );

  const recettesCumulees = recettes.reduce((s, r) => s + r.montantVerse, 0);
  const recettesAttendues = recettes.reduce((s, r) => s + r.montantAttendu, 0);
  const recettesCeMois = recettes
    .filter((r) => r.date.startsWith(currentMonthPrefix))
    .reduce((s, r) => s + r.montantVerse, 0);

  const depensesCumulees = depenses.reduce((s, d) => s + d.montant, 0);
  const beneficeNet = recettesCumulees - depensesCumulees;
  const valeurRecuperee = beneficeNet + (moto.prixVente ?? 0);
  const resultatGlobal = valeurRecuperee - moto.prixAchat;
  const amortissementPct =
    moto.prixAchat > 0
      ? Math.max(0, Math.round((valeurRecuperee / moto.prixAchat) * 100))
      : 0;

  const activeAff = getActiveAffectationForMoto(moto.id, allAffectations);
  const chauffeurActuel = activeAff
    ? allChauffeurs.find((c) => !c.deletedAt && c.id === activeAff.chauffeurId) ??
      null
    : null;

  const dailyExpected = getExpectedDailyForMoto(
    moto.id,
    allAffectations,
    allChauffeurs,
    allRecettes
  );

  // Comptage sans doublon des jours d'immobilisation
  const immobilizedDays = new Set<string>();
  let coutPannes = 0;

  for (const p of pannes) {
    coutPannes += p.coutReel ?? p.coutEstime;
    const endDate =
      p.statut === "resolue" && p.dateFin ? p.dateFin : referenceToday;
    const days = diffDaysInclusive(p.dateDebut, endDate);
    for (let i = 0; i < days && i < 3650; i++) {
      immobilizedDays.add(addDaysISO(p.dateDebut, i));
    }
  }

  const joursImmobilisation = immobilizedDays.size;
  const manqueAGagner = joursImmobilisation * dailyExpected;

  return {
    motoId: moto.id,
    recettesCumulees,
    recettesAttendues,
    depensesCumulees,
    beneficeNet,
    resultatGlobal,
    amortissementPct,
    joursImmobilisation,
    manqueAGagner,
    coutPannes,
    chauffeurActuel,
    recettesCeMois,
  };
}

export interface ChauffeurStats {
  chauffeurId: string;
  totalVerse: number;
  totalAttendu: number;
  impayes: number;
  tauxRegularite: number;
  nbJours: number;
  meilleurJour: { date: string; montant: number } | null;
  motoActuelle: Moto | null;
}

export function computeChauffeurStats(
  chauffeur: Chauffeur,
  allRecettes: Recette[],
  allAffectations: Affectation[],
  allMotos: Moto[]
): ChauffeurStats {
  const recettes = allRecettes.filter(
    (r) => !r.deletedAt && r.chauffeurId === chauffeur.id
  );
  const totalVerse = recettes.reduce((s, r) => s + r.montantVerse, 0);
  const totalAttendu = recettes.reduce((s, r) => s + r.montantAttendu, 0);
  const impayes = Math.max(0, totalAttendu - totalVerse);

  const tauxRegularite =
    totalAttendu > 0
      ? Math.min(100, Math.round((totalVerse / totalAttendu) * 100))
      : recettes.length > 0
      ? 100
      : 0;

  let meilleurJour: { date: string; montant: number } | null = null;
  const byDay = new Map<string, number>();
  for (const r of recettes) {
    byDay.set(r.date, (byDay.get(r.date) ?? 0) + r.montantVerse);
  }
  for (const [date, montant] of byDay.entries()) {
    if (!meilleurJour || montant > meilleurJour.montant) {
      meilleurJour = { date, montant };
    }
  }

  const activeAff = getActiveAffectationForChauffeur(
    chauffeur.id,
    allAffectations
  );
  const motoActuelle = activeAff
    ? allMotos.find((m) => !m.deletedAt && m.id === activeAff.motoId) ?? null
    : null;

  return {
    chauffeurId: chauffeur.id,
    totalVerse,
    totalAttendu,
    impayes,
    tauxRegularite,
    nbJours: byDay.size,
    meilleurJour,
    motoActuelle,
  };
}

export type PeriodPreset =
  | "today"
  | "7d"
  | "month"
  | "3m"
  | "year"
  | "custom";

export interface DateRange {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
}

export function resolvePeriodRange(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
  referenceToday = todayISO()
): DateRange {
  let start = referenceToday;
  let end = referenceToday;

  if (preset === "today") {
    start = referenceToday;
    end = referenceToday;
  } else if (preset === "7d") {
    start = addDaysISO(referenceToday, -6);
    end = referenceToday;
  } else if (preset === "month") {
    start = `${referenceToday.slice(0, 7)}-01`;
    end = referenceToday;
  } else if (preset === "3m") {
    const [y, m] = referenceToday.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 3, 1));
    start = d.toISOString().slice(0, 10);
    end = referenceToday;
  } else if (preset === "year") {
    start = `${referenceToday.slice(0, 4)}-01-01`;
    end = referenceToday;
  } else if (preset === "custom") {
    start = customStart || addDaysISO(referenceToday, -29);
    end = customEnd || referenceToday;
    if (end < start) {
      const tmp = start;
      start = end;
      end = tmp;
    }
  }

  const spanDays = Math.max(1, diffDaysInclusive(start, end));
  const prevEnd = addDaysISO(start, -1);
  const prevStart = addDaysISO(prevEnd, -(spanDays - 1));

  return { start, end, prevStart, prevEnd };
}

export type ChartGranularity = "day" | "week" | "month";

export interface ChartPoint {
  key: string;
  label: string;
  recettes: number;
  depenses: number;
  benefice: number;
}

/**
 * Clé de semaine « AAAA-Sxx ». Par défaut la semaine commence le lundi (norme ISO).
 * Avec weekStartsOn = 0, le dimanche est rattaché à la semaine qui suit.
 */
export function getWeekKey(isoDate: string, weekStartsOn: 0 | 1 = 1): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (weekStartsOn === 0 ? 1 : 0)));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7
  );
  return `${dt.getUTCFullYear()}-S${String(weekNo).padStart(2, "0")}`;
}

export function buildTimeSeries(
  range: { start: string; end: string },
  granularity: ChartGranularity,
  recettes: Recette[],
  depenses: Depense[],
  weekStartsOn: 0 | 1 = 1
): ChartPoint[] {
  const buckets = new Map<string, ChartPoint>();

  if (granularity === "day") {
    const totalDays = Math.min(366, diffDaysInclusive(range.start, range.end));
    for (let i = 0; i < totalDays; i++) {
      const d = addDaysISO(range.start, i);
      buckets.set(d, {
        key: d,
        label: formatDateShortFR(d),
        recettes: 0,
        depenses: 0,
        benefice: 0,
      });
    }
  } else if (granularity === "week") {
    const totalDays = Math.min(730, diffDaysInclusive(range.start, range.end));
    for (let i = 0; i < totalDays; i++) {
      const d = addDaysISO(range.start, i);
      const wk = getWeekKey(d, weekStartsOn);
      if (!buckets.has(wk)) {
        buckets.set(wk, {
          key: wk,
          label: wk.slice(5),
          recettes: 0,
          depenses: 0,
          benefice: 0,
        });
      }
    }
  } else {
    const startMonth = range.start.slice(0, 7);
    const endMonth = range.end.slice(0, 7);
    let [cy, cm] = startMonth.split("-").map(Number);
    const [ey, em] = endMonth.split("-").map(Number);
    let safety = 0;
    while ((cy < ey || (cy === ey && cm <= em)) && safety < 48) {
      safety++;
      const key = `${cy}-${String(cm).padStart(2, "0")}`;
      const lbl = new Intl.DateTimeFormat("fr-FR", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(cy, cm - 1, 1)));
      buckets.set(key, {
        key,
        label: lbl,
        recettes: 0,
        depenses: 0,
        benefice: 0,
      });
      cm++;
      if (cm > 12) {
        cm = 1;
        cy++;
      }
    }
  }

  const keyForDate = (d: string) => {
    if (granularity === "day") return d;
    if (granularity === "week") return getWeekKey(d, weekStartsOn);
    return d.slice(0, 7);
  };

  for (const r of recettes) {
    if (r.deletedAt || r.date < range.start || r.date > range.end) continue;
    const k = keyForDate(r.date);
    const pt = buckets.get(k);
    if (pt) {
      pt.recettes += r.montantVerse;
    }
  }

  for (const d of depenses) {
    if (d.deletedAt || d.date < range.start || d.date > range.end) continue;
    const k = keyForDate(d.date);
    const pt = buckets.get(k);
    if (pt) {
      pt.depenses += d.montant;
    }
  }

  const out: ChartPoint[] = [];
  for (const pt of buckets.values()) {
    pt.benefice = pt.recettes - pt.depenses;
    out.push(pt);
  }
  return out;
}

export interface DashboardMetrics {
  recettesTotal: number;
  recettesDeltaPct: number | null;
  depensesTotal: number;
  depensesDeltaPct: number | null;
  beneficeNet: number;
  beneficeDeltaPct: number | null;
  investissementTotal: number;
  amortissementGlobalPct: number;
  tauxRemplissagePct: number;
  recettesAttenduesTotal: number;
  topMotos: Array<{
    moto: Moto;
    recettes: number;
    depenses: number;
    beneficeNet: number;
  }>;
  topChauffeurs: Array<{
    chauffeur: Chauffeur;
    totalVerse: number;
    tauxRegularite: number;
    impayes: number;
  }>;
  meilleursJoursSemaine: Array<{
    jour: string;
    moyenne: number;
    total: number;
  }>;
  meilleuresSemaines: Array<{ semaine: string; total: number }>;
  meilleursMois: Array<{ mois: string; total: number }>;
  rentabiliteMotos: Array<{
    moto: Moto;
    stats: MotoStats;
  }>;
  alertes: {
    motosEnPanne: Array<{ moto: Moto; jours: number; critique: boolean }>;
    impayesChauffeurs: Array<{ chauffeur: Chauffeur; montant: number }>;
    motosSansRecetteAujourdHui: Moto[];
    motosFaibleRentabilite: Array<{ moto: Moto; beneficeNet: number }>;
  };
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

const WEEKDAY_NAMES = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
];

export function computeDashboardMetrics(
  range: DateRange,
  data: {
    motos: Moto[];
    chauffeurs: Chauffeur[];
    affectations: Affectation[];
    recettes: Recette[];
    depenses: Depense[];
    pannes: Panne[];
  },
  referenceToday = todayISO(),
  weekStartsOn: 0 | 1 = 1
): DashboardMetrics {
  const motos = data.motos.filter((m) => !m.deletedAt);
  const motoIds = new Set(motos.map((m) => m.id));
  const chauffeurs = data.chauffeurs.filter((c) => !c.deletedAt);
  const affectations = data.affectations.filter(
    (a) => !a.deletedAt && motoIds.has(a.motoId)
  );
  // Les recettes, dépenses et pannes d'une moto supprimée ne comptent plus nulle part :
  // sinon les totaux ne correspondraient plus à la somme des motos affichées.
  const recettes = data.recettes.filter((r) => !r.deletedAt && motoIds.has(r.motoId));
  const depenses = data.depenses.filter((d) => !d.deletedAt && motoIds.has(d.motoId));
  const pannes = data.pannes.filter((p) => !p.deletedAt && motoIds.has(p.motoId));

  const periodRecettes = recettes.filter(
    (r) => r.date >= range.start && r.date <= range.end
  );
  const prevRecettes = recettes.filter(
    (r) => r.date >= range.prevStart && r.date <= range.prevEnd
  );

  const periodDepenses = depenses.filter(
    (d) => d.date >= range.start && d.date <= range.end
  );
  const prevDepenses = depenses.filter(
    (d) => d.date >= range.prevStart && d.date <= range.prevEnd
  );

  const recettesTotal = periodRecettes.reduce((s, r) => s + r.montantVerse, 0);
  const recettesAttenduesTotal = periodRecettes.reduce(
    (s, r) => s + r.montantAttendu,
    0
  );
  const prevRecettesTotal = prevRecettes.reduce(
    (s, r) => s + r.montantVerse,
    0
  );

  const depensesTotal = periodDepenses.reduce((s, d) => s + d.montant, 0);
  const prevDepensesTotal = prevDepenses.reduce((s, d) => s + d.montant, 0);

  const beneficeNet = recettesTotal - depensesTotal;
  const prevBeneficeNet = prevRecettesTotal - prevDepensesTotal;

  // Investissement global cumulé de toute la flotte (pour l'amortissement)
  const investissementTotal = motos.reduce((s, m) => s + m.prixAchat, 0);
  const allTimeRecettes = recettes.reduce((s, r) => s + r.montantVerse, 0);
  const allTimeDepenses = depenses.reduce((s, d) => s + d.montant, 0);
  const allTimeVentes = motos.reduce((s, m) => s + (m.prixVente ?? 0), 0);
  const allTimeNet = allTimeRecettes - allTimeDepenses + allTimeVentes;

  const amortissementGlobalPct =
    investissementTotal > 0
      ? Math.max(0, Math.round((allTimeNet / investissementTotal) * 100))
      : 0;

  const tauxRemplissagePct =
    recettesAttenduesTotal > 0
      ? Math.min(100, Math.round((recettesTotal / recettesAttenduesTotal) * 100))
      : periodRecettes.length > 0
      ? 100
      : 0;

  // Classement motos sur la période sélectionnée
  const topMotos = motos
    .map((moto) => {
      const rec = periodRecettes
        .filter((r) => r.motoId === moto.id)
        .reduce((s, r) => s + r.montantVerse, 0);
      const dep = periodDepenses
        .filter((d) => d.motoId === moto.id)
        .reduce((s, d) => s + d.montant, 0);
      return {
        moto,
        recettes: rec,
        depenses: dep,
        beneficeNet: rec - dep,
      };
    })
    .sort((a, b) => b.beneficeNet - a.beneficeNet);

  // Classement chauffeurs sur la période sélectionnée
  const topChauffeurs = chauffeurs
    .map((chauffeur) => {
      const recs = periodRecettes.filter((r) => r.chauffeurId === chauffeur.id);
      const totalVerse = recs.reduce((s, r) => s + r.montantVerse, 0);
      const totalAttendu = recs.reduce((s, r) => s + r.montantAttendu, 0);
      const impayes = Math.max(0, totalAttendu - totalVerse);
      const tauxRegularite =
        totalAttendu > 0
          ? Math.min(100, Math.round((totalVerse / totalAttendu) * 100))
          : 0;
      return { chauffeur, totalVerse, tauxRegularite, impayes };
    })
    .filter((c) => c.totalVerse > 0 || c.impayes > 0)
    .sort((a, b) => b.totalVerse - a.totalVerse);

  // Meilleurs jours de la semaine (Lundi .. Dimanche)
  const dayAgg = new Map<number, { total: number; dates: Set<string> }>();
  for (let i = 0; i < 7; i++) {
    dayAgg.set(i, { total: 0, dates: new Set() });
  }
  for (const r of periodRecettes) {
    const [y, m, d] = r.date.split("-").map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const bucket = dayAgg.get(wd)!;
    bucket.total += r.montantVerse;
    bucket.dates.add(r.date);
  }
  const orderedWeekdays = weekStartsOn === 0 ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  const meilleursJoursSemaine = orderedWeekdays
    .map((wd) => {
      const b = dayAgg.get(wd)!;
      const count = b.dates.size;
      return {
        jour: WEEKDAY_NAMES[wd],
        moyenne: count > 0 ? Math.round(b.total / count) : 0,
        total: b.total,
      };
    })
    .sort((a, b) => b.moyenne - a.moyenne);

  // Meilleures semaines et meilleurs mois
  const weekTotals = new Map<string, number>();
  const monthTotals = new Map<string, number>();
  for (const r of periodRecettes) {
    const wk = getWeekKey(r.date, weekStartsOn);
    weekTotals.set(wk, (weekTotals.get(wk) ?? 0) + r.montantVerse);
    const mk = r.date.slice(0, 7);
    monthTotals.set(mk, (monthTotals.get(mk) ?? 0) + r.montantVerse);
  }

  const meilleuresSemaines = Array.from(weekTotals.entries())
    .map(([semaine, total]) => ({ semaine, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const meilleursMois = Array.from(monthTotals.entries())
    .map(([mk, total]) => {
      const [y, m] = mk.split("-").map(Number);
      const label = new Intl.DateTimeFormat("fr-FR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(y, m - 1, 1)));
      return { mois: label, total };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  // Tableau rentabilité cumulée par moto
  const rentabiliteMotos = motos.map((moto) => ({
    moto,
    stats: computeMotoStats(
      moto,
      recettes,
      depenses,
      pannes,
      affectations,
      chauffeurs,
      referenceToday
    ),
  }));

  // Alertes opérationnelles
  const motosEnPanne = motos
    .filter((m) => m.statut === "en_panne")
    .map((moto) => {
      const activePanne = pannes
        .filter((p) => p.motoId === moto.id && p.statut !== "resolue")
        .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut))[0];
      const jours = activePanne
        ? Math.max(1, diffDaysInclusive(activePanne.dateDebut, referenceToday))
        : 1;
      return {
        moto,
        jours,
        critique: jours > 7,
      };
    });

  const impayesChauffeurs = chauffeurs
    .map((chauffeur) => {
      const stats = computeChauffeurStats(
        chauffeur,
        recettes,
        affectations,
        motos
      );
      return { chauffeur, montant: stats.impayes };
    })
    .filter((item) => item.montant > 0)
    .sort((a, b) => b.montant - a.montant);

  const todayMotoIdsWithRecette = new Set(
    recettes.filter((r) => r.date === referenceToday).map((r) => r.motoId)
  );
  const motosSansRecetteAujourdHui = motos.filter(
    (m) => m.statut === "en_service" && !todayMotoIdsWithRecette.has(m.id)
  );

  // Faible rentabilité : une moto en activité, achetée depuis plus de 30 jours,
  // dont le net (recettes - dépenses) des 30 derniers jours est négatif.
  const windowStart = addDaysISO(referenceToday, -29);
  const motosFaibleRentabilite = motos
    .filter(
      (m) => m.statut !== "vendue" && m.dateAchat <= addDaysISO(referenceToday, -30)
    )
    .map((moto) => {
      const rec = recettes
        .filter((r) => r.motoId === moto.id && r.date >= windowStart && r.date <= referenceToday)
        .reduce((sum, r) => sum + r.montantVerse, 0);
      const dep = depenses
        .filter((d) => d.motoId === moto.id && d.date >= windowStart && d.date <= referenceToday)
        .reduce((sum, d) => sum + d.montant, 0);
      return { moto, beneficeNet: rec - dep };
    })
    .filter((x) => x.beneficeNet < 0)
    .sort((x, y) => x.beneficeNet - y.beneficeNet)
    .slice(0, 5);

  return {
    recettesTotal,
    recettesDeltaPct: calcDeltaPct(recettesTotal, prevRecettesTotal),
    depensesTotal,
    depensesDeltaPct: calcDeltaPct(depensesTotal, prevDepensesTotal),
    beneficeNet,
    beneficeDeltaPct: calcDeltaPct(beneficeNet, prevBeneficeNet),
    investissementTotal,
    amortissementGlobalPct,
    tauxRemplissagePct,
    recettesAttenduesTotal,
    topMotos,
    topChauffeurs,
    meilleursJoursSemaine,
    meilleuresSemaines,
    meilleursMois,
    rentabiliteMotos,
    alertes: {
      motosEnPanne,
      impayesChauffeurs,
      motosSansRecetteAujourdHui,
      motosFaibleRentabilite,
    },
  };
}

// ---------------------------------------------------------------------------
// Versements : périodes, paiement du chauffeur, fonds de fonctionnement
// ---------------------------------------------------------------------------

export type VersementPeriod = "week" | "month" | "year" | "all";

export interface VersementRange {
  start: string;
  end: string;
  label: string;
}

/** Plage de dates (incluses) de la période affichée autour de `anchor`. */
export function versementRange(
  period: Exclude<VersementPeriod, "all">,
  anchor: string,
  weekStartsOn: 0 | 1 = 1
): VersementRange {
  if (period === "week") {
    const [y, m, d] = anchor.split("-").map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const offset = (dow - weekStartsOn + 7) % 7;
    const start = addDaysISO(anchor, -offset);
    const end = addDaysISO(start, 6);
    return {
      start,
      end,
      label: `Du ${formatDateShortFR(start)} au ${formatDateShortFR(end)}`,
    };
  }
  if (period === "month") {
    const [y, m] = anchor.split("-").map(Number);
    const start = `${anchor.slice(0, 7)}-01`;
    const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat("fr-FR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, 1)));
    return { start, end, label: label.charAt(0).toUpperCase() + label.slice(1) };
  }
  const year = anchor.slice(0, 4);
  return { start: `${year}-01-01`, end: `${year}-12-31`, label: `Année ${year}` };
}

/** Décale l'ancre d'une période (semaine, mois ou année). */
export function shiftAnchor(
  period: Exclude<VersementPeriod, "all">,
  anchor: string,
  delta: number
): string {
  if (period === "week") return addDaysISO(anchor, delta * 7);
  const [y, m, d] = anchor.split("-").map(Number);
  if (period === "month") {
    const first = new Date(Date.UTC(y, m - 1 + delta, 1));
    const lastDay = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)
    ).getUTCDate();
    return new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay))
    )
      .toISOString()
      .slice(0, 10);
  }
  return `${String(y + delta).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(
    Math.min(d, 28)
  ).padStart(2, "0")}`;
}

/** Total versé par un chauffeur sur un mois (AAAA-MM). */
export function recetteDuMois(
  chauffeurId: string,
  mois: string,
  recettes: Recette[]
): number {
  return recettes
    .filter(
      (r) => !r.deletedAt && r.chauffeurId === chauffeurId && r.date.startsWith(mois)
    )
    .reduce((sum, r) => sum + r.montantVerse, 0);
}

/**
 * Affectation d'un chauffeur valable à une date donnée (pas seulement l'actuelle) :
 * c'est ce qui garde l'historique juste après un changement de moto.
 */
export function getAffectationForChauffeurAt(
  chauffeurId: string,
  date: string,
  affectations: Affectation[]
): Affectation | undefined {
  return affectations
    .filter(
      (a) =>
        !a.deletedAt &&
        a.chauffeurId === chauffeurId &&
        a.dateDebut <= date &&
        (a.dateFin === null || a.dateFin >= date)
    )
    .sort((x, y) => y.dateDebut.localeCompare(x.dateDebut))[0];
}

/** Solde du fonds de fonctionnement détenu par un chauffeur. */
export function soldeFonds(
  chauffeurId: string,
  mouvements: FondsMouvement[]
): { remis: number; achats: number; retours: number; solde: number } {
  let remis = 0;
  let achats = 0;
  let retours = 0;
  for (const f of mouvements) {
    if (f.deletedAt || f.chauffeurId !== chauffeurId) continue;
    if (f.type === "dotation") remis += f.montant;
    else if (f.type === "achat") achats += f.montant;
    else retours += f.montant;
  }
  return { remis, achats, retours, solde: remis - achats - retours };
}
