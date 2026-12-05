import { NextRequest } from "next/server";
import { accessUpdateSchema, normalizeUsername, parsePermissions } from "@/src/lib/espace";
import { prisma } from "@/src/lib/prisma";
import { hashPassword } from "@/src/server/auth/crypto";
import { requireAdminSession } from "@/src/server/auth/guard";
import { fail, ok, readJson } from "@/src/server/espace/http";

/** Compte de connexion d'un chauffeur : lecture (administrateur uniquement). */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession(req);
  if (!session) return fail("Non autorisé.", 401);
  const { id } = await params;

  const chauffeur = await prisma.chauffeur.findUnique({
    where: { id },
    select: { id: true, telephone: true, deletedAt: true },
  });
  // Le chauffeur n'existe pas encore sur le serveur tant que la synchro n'est pas passée
  if (!chauffeur || chauffeur.deletedAt) {
    return ok({ synced: false, account: null });
  }

  const account = await prisma.chauffeurAccount.findUnique({ where: { chauffeurId: id } });
  return ok({
    synced: true,
    identifiant: normalizeUsername(chauffeur.telephone),
    account: account
      ? {
          username: account.username,
          active: account.active,
          mustChangePassword: account.mustChangePassword,
          permissions: parsePermissions(account.permissions),
          lastLoginAt: account.lastLoginAt?.toISOString() ?? null,
        }
      : null,
  });
}

/**
 * Crée l'accès (mot de passe provisoire obligatoire) ou met à jour les droits, l'état actif
 * et, si fourni, le mot de passe (le chauffeur devra alors en choisir un nouveau).
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireAdminSession(req);
  if (!session) return fail("Non autorisé.", 401);
  const { id } = await params;

  const parsed = accessUpdateSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Données invalides.", 400);

  const chauffeur = await prisma.chauffeur.findUnique({ where: { id } });
  if (!chauffeur || chauffeur.deletedAt) {
    return fail(
      "Ce chauffeur n'est pas encore enregistré sur le serveur. Attendez la fin de la synchronisation, puis réessayez.",
      404
    );
  }

  const existing = await prisma.chauffeurAccount.findUnique({ where: { chauffeurId: id } });
  const permissions = JSON.stringify(parsed.data.permissions);

  if (!existing) {
    if (!parsed.data.password) {
      return fail("Choisissez un mot de passe provisoire pour créer l'accès.", 400);
    }
    const username = normalizeUsername(chauffeur.telephone);
    if (username.length < 6) {
      return fail("Le numéro de téléphone du chauffeur est invalide : corrigez-le d'abord.", 400);
    }
    const clash = await prisma.chauffeurAccount.findUnique({ where: { username } });
    if (clash) {
      return fail("Un autre chauffeur utilise déjà ce numéro de téléphone comme identifiant.", 409);
    }
    await prisma.chauffeurAccount.create({
      data: {
        chauffeurId: id,
        username,
        passwordHash: hashPassword(parsed.data.password),
        mustChangePassword: true,
        permissions,
        active: parsed.data.active,
      },
    });
    return ok({ ok: true, created: true, identifiant: username }, 201);
  }

  await prisma.chauffeurAccount.update({
    where: { id: existing.id },
    data: {
      permissions,
      active: parsed.data.active,
      ...(parsed.data.password
        ? { passwordHash: hashPassword(parsed.data.password), mustChangePassword: true }
        : {}),
    },
  });
  return ok({ ok: true, created: false, identifiant: existing.username });
}
