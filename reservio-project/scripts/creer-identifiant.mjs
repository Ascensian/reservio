/**
 * Gives a password to an existing profile (test data, accounts created before real login), or changes it.
 *   node --env-file=.env.local scripts/creer-identifiant.mjs client camille.martin@example.com "un mot de passe"
 *   node --env-file=.env.local scripts/creer-identifiant.mjs partenaire contact@gites-vercors.example "un mot de passe"
 * Administrator tool: it uses the secret key. Run 004_authentification.sql first.
 */
import { createClient } from "@supabase/supabase-js";

const TABLES = {
  client: { schema: "clients", table: "utilisateurs", email: "email" },
  partenaire: { schema: "partenaires", table: "comptes", email: "email_contact" },
};

const [role, adresse, password] = process.argv.slice(2);
const cible = Object.hasOwn(TABLES, role ?? "") ? TABLES[role] : null;

function arreter(message) {
  console.error(message);
  process.exit(1);
}

if (!cible || !adresse || !password || password.length < 8)
  arreter("Usage : node --env-file=.env.local scripts/creer-identifiant.mjs client|partenaire <email> <mot de passe, 8 caractères min.>");

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const email = adresse.trim().toLowerCase();
const profils = () => supabase.schema(cible.schema).from(cible.table);

const { data: profil, error } = await profils().select("id, auth_user_id").eq(cible.email, email).maybeSingle();
if (error) arreter(`Lecture impossible : ${error.message}`);
if (!profil) arreter(`Aucun compte ${role} avec l'email ${email}.`);

if (profil.auth_user_id) {
  const { error: echec } = await supabase.auth.admin.updateUserById(profil.auth_user_id, { password });
  if (echec) arreter(`Mot de passe non modifié : ${echec.message}`);
  console.log(`Mot de passe modifié pour ${email}.`);
} else {
  const { data, error: echec } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (echec) arreter(`Identifiant non créé : ${echec.message}`);
  const { error: lien } = await profils().update({ auth_user_id: data.user.id }).eq("id", profil.id);
  if (lien) {
    await supabase.auth.admin.deleteUser(data.user.id);
    arreter(`Compte non lié : ${lien.message}`);
  }
  console.log(`Identifiant créé : ${email} peut se connecter.`);
}
