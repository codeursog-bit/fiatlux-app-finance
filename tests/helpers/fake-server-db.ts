import type { Row, SyncDelegate, TxLike } from "@/src/server/sync/tables";

/** Base en mémoire qui imite les méthodes Prisma utilisées par le moteur de synchro. */
export function fakeDb() {
  const tables: Record<string, Map<string, Row>> = {
    moto: new Map(),
    chauffeur: new Map(),
    affectation: new Map(),
    recette: new Map(),
    depense: new Map(),
    panne: new Map(),
    paiementChauffeur: new Map(),
    fondsMouvement: new Map(),
  };
  const changes: Array<{ seq: number; table: string; recordId: string; origin: string }> = [];
  let seq = 0;

  const delegate = (name: string): SyncDelegate => ({
    async findUnique({ where }) {
      const row = tables[name].get(where.id);
      return row ? { ...row } : null;
    },
    async findMany(args) {
      const ids = args.where?.id.in;
      return [...tables[name].values()]
        .filter((r) => !ids || ids.includes(r.id as string))
        .map((r) => ({ ...r }));
    },
    async create({ data }) {
      tables[name].set(data.id as string, { ...data });
    },
    async update({ where, data }) {
      tables[name].set(where.id, { ...tables[name].get(where.id), ...data });
    },
  });

  const tx: TxLike = {
    moto: delegate("moto"),
    chauffeur: delegate("chauffeur"),
    affectation: delegate("affectation"),
    recette: delegate("recette"),
    depense: delegate("depense"),
    panne: delegate("panne"),
    paiementChauffeur: delegate("paiementChauffeur"),
    fondsMouvement: delegate("fondsMouvement"),
    change: {
      async create({ data }) {
        seq++;
        changes.push({ seq, ...data });
        return { seq };
      },
      async findMany({ where, take }) {
        return changes.filter((c) => c.seq > where.seq.gt).slice(0, take);
      },
    },
  };
  return { tx, tables, changes };
}