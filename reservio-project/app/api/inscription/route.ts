import * as clients from "@/modules/clients";
import * as partenaires from "@/modules/partenaires";
import { ErreurMetier } from "@/modules/shared/kernel";
import { authClient, exigerOrigine, sessionPour } from "../_lib/auth";
import { corpsJson, repondre, texte } from "../_lib/http";

export async function POST(req: Request) {
  return repondre(async () => {
    exigerOrigine(req);
    const b = await corpsJson(req);
    const role = texte(b, "role");
    const nom = texte(b, "nom")?.trim() ?? "";
    const email = texte(b, "email")?.trim().toLowerCase() ?? "";
    const password = texte(b, "password") ?? "";
    const iban = texte(b, "iban")?.trim() || undefined;
    if (role !== "client" && role !== "partenaire") throw new ErreurMetier("PARAMETRE_INVALIDE", "Type de compte invalide.");
    if (!nom || !/^\S+@\S+\.\S+$/.test(email)) throw new ErreurMetier("PARAMETRE_INVALIDE", "Nom ou email invalide.");
    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      throw new ErreurMetier("PARAMETRE_INVALIDE", "Le mot de passe doit contenir au moins 8 caractères et au maximum 72 octets.");
    }
    if (iban && role === "partenaire") partenaires.masquerIban(iban);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Configuration Supabase Auth manquante.");
    const settings = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: key },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!settings.ok) throw new Error(`Impossible de vérifier les paramètres Supabase Auth (${settings.status}).`);
    const configuration: unknown = await settings.json();
    if (!configuration || typeof configuration !== "object" || !("mailer_autoconfirm" in configuration) || configuration.mailer_autoconfirm !== true) {
      throw new ErreurMetier("CONFIGURATION_AUTH", "L'inscription immédiate nécessite de désactiver la confirmation email dans Supabase.", 503);
    }

    if (role === "client" ? await clients.trouverClientParEmail(email) : await partenaires.trouverPartenaireParEmail(email)) {
      throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);
    }
    const auth = await authClient();
    const { data, error } = await auth.auth.signUp({ email, password });
    if (error) {
      if (error.code === "user_already_exists") throw new ErreurMetier("DOUBLON", "Un compte existe déjà avec cet email.", 409);
      if (error.status === 400 || error.status === 422) throw new ErreurMetier("INSCRIPTION_INVALIDE", "Inscription refusée. Vérifiez vos informations.");
      throw error;
    }
    if (!data.user || !data.session) {
      throw new ErreurMetier("CONFIGURATION_AUTH", "Compte créé sans session. Vérifiez les paramètres de confirmation email.", 503);
    }
    try {
      if (role === "client") {
        await clients.inscrireClient({ authUserId: data.user.id, nom, email, telephone: texte(b, "telephone") });
      } else {
        await partenaires.inscrirePartenaire({ authUserId: data.user.id, raisonSociale: nom, emailContact: email, iban });
      }
    } catch (error) {
      console.error("[inscription] création du profil échouée", error);
      const session = await sessionPour(data.user.id, role);
      if (session) return session;
      throw new ErreurMetier("PROFIL_NON_CREE", "Le compte Auth a été créé mais pas son profil. Contactez un administrateur.", 503);
    }
    const session = await sessionPour(data.user.id, role);
    if (!session) throw new Error("Profil créé mais introuvable.");
    return session;
  }, 201);
}
