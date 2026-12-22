import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Conditions | Terms — Urgences Québec",
  description: "Conditions d'utilisation de Urgences Québec.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-[var(--text-primary)]">
      <Link href="/" className="text-sm font-bold text-[#0F6E9B]">
        ← Urgences Québec
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold text-[var(--text-strong)]">Conditions / Terms</h1>

      <section className="mt-6 space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-bold text-[var(--text-strong)]">Français</h2>
        <p>
          Urgences Québec est un outil d&apos;information. Il ne remplace pas un avis médical. En cas d&apos;urgence, composez
          toujours le 911.
        </p>
        <p>
          Les temps d&apos;attente affichés sont des estimations pour les cas non prioritaires, publiées par le gouvernement
          du Québec. Ils peuvent changer rapidement.
        </p>
        <p>
          L&apos;abonnement Pro coûte 9,99 $ CAD par année et se renouvelle automatiquement, sauf annulation au moins 24 h
          avant la fin de la période. La passe 48 h coûte 2,99 $ CAD, en paiement unique, sans renouvellement. Les achats
          se font dans l&apos;App Store ou Google Play. Restaurez vos achats depuis l&apos;onglet Pro.
        </p>
        <p>L&apos;app de base reste gratuite et sans publicité.</p>
      </section>

      <section className="mt-8 space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-bold text-[var(--text-strong)]">English</h2>
        <p>
          Urgences Québec is an informational tool. It is not medical advice. In an emergency, always call 911.
        </p>
        <p>
          Posted wait times are estimates for non-priority cases, published by the Government of Quebec. They can change
          quickly.
        </p>
        <p>
          Pro costs $9.99 CAD per year and renews automatically unless cancelled at least 24 hours before the period ends.
          The 48-hour pass costs $2.99 CAD as a one-time payment and does not renew. Purchases are made in the App Store
          or Google Play. Restore purchases from the Pro tab.
        </p>
        <p>The basic app stays free and ad-free.</p>
      </section>
    </main>
  );
}
