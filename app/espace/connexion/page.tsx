import { redirect } from "next/navigation";

/** Ancien lien : la connexion est unique, sur /connexion (le numéro de téléphone mène à l'espace chauffeur). */
export default function EspaceConnexionPage() {
  redirect("/connexion");
}
