This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Passerelle API

Le proxy Next.js est le point d'entrée de l'API sur `/api/*`. Il traite les
requêtes avant les routes métier, applique CORS et ajoute `X-Request-Id` aux
réponses ; les anciens chemins `/server/api/*` ne sont plus exposés. L'authentification et l'autorisation restent
vérifiées dans les routes. Cette passerelle intégrée ne limite pas le débit et
ne remplace pas un service de gateway dédié. Voir `docs/API.md`.

Pour exécuter les tests unitaires (passerelle, composants et logique métier),
sans serveur ni base de données :

```bash
npm run test:unit
```

Pour lancer uniquement les tests des composants : `npm run test:components`.

Pour tester la règle SQL d'annulation, utiliser uniquement une base PostgreSQL
de test isolée avec les schémas 001, 002 et 004 déjà appliqués :

```bash
psql "$DATABASE_URL_TEST" -v ON_ERROR_STOP=1 -f tests/annulation.sql
```

## Authentification Supabase

Configurer `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` et
`SUPABASE_SECRET_KEY` dans `.env.local`. La clé secrète doit rester côté serveur.
Appliquer les schémas de `app/supabase/schemas/` et leurs règles de sécurité.
Pour une base existante, appliquer `004_penalites_annulation.sql` dans l'éditeur
SQL Supabase afin d'activer les nouveaux frais d'annulation.

L'inscription immédiate utilise Supabase Auth : désactiver « Confirm email »
dans les réglages du fournisseur Email sur le tableau de bord Supabase. Sans ce
réglage, l'inscription est bloquée avant la création du compte. Sans vérification
email, une personne peut s'inscrire avec l'adresse d'un tiers : ce mode est
réservé à la démonstration, pas à une mise en production.

Les nouveaux comptes utilisent l'identifiant de leur utilisateur Supabase Auth
comme identifiant de profil. Les anciens profils de démonstration ne sont pas
récupérés. Les JWT sont stockés en cookies HTTP-only ; Supabase gère les mots de
passe. Les endpoints et leurs autorisations sont décrits dans `docs/API.md`.
Pour tester les parcours d'authentification avec un Supabase simulé :

```bash
npm run build
node --test tests/auth-access.test.mjs
```

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
