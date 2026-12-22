import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Confidentialité | Privacy — Urgences Québec",
  description: "Politique de confidentialité de Urgences Québec, conforme à la Loi 25.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8 text-[var(--text-primary)]">
      <Link href="/" className="text-sm font-bold text-[#0F6E9B]">
        ← Urgences Québec
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold text-[var(--text-strong)]">Confidentialité / Privacy</h1>

      <section className="mt-6 space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-bold text-[var(--text-strong)]">Français — Loi 25</h2>
        <p>
          Urgences Québec n&apos;exige aucun compte. Il n&apos;y a pas de connexion, pas de publicité et pas de vente de données.
        </p>
        <p>
          Les lieux enregistrés, médecins enregistrés, alertes d&apos;attente, langue, thème et liste de départ restent
          uniquement sur votre appareil (navigateur ou téléphone). Ces renseignements ne sont pas envoyés à un serveur
          pour créer un profil.
        </p>
        <p>
          La position GPS ou le code postal sert seulement à calculer les distances et les temps de trajet. Le code postal
          est envoyé à notre service de géocodage pour trouver des coordonnées au Québec. Les temps de trajet peuvent
          passer par un service public de calcul d&apos;itinéraire; en cas d&apos;échec, l&apos;app estime le trajet à partir de la distance.
        </p>
        <p>
          Les temps d&apos;attente viennent des données publiques du gouvernement du Québec. Les actualités viennent de flux
          publics, avec un message de repli si le flux est indisponible.
        </p>
        <p>
          Les achats Pro sont traités par Apple ou Google. Nous ne recevons pas votre numéro de carte. Un reçu local peut
          être conservé sur l&apos;appareil pour restaurer l&apos;accès Pro.
        </p>
        <p>
          Pour une question de confidentialité : utilisez la page du projet GitHub yanikphoto/Urgences-Hopitaux.
        </p>
      </section>

      <section className="mt-8 space-y-3 text-sm leading-relaxed">
        <h2 className="text-lg font-bold text-[var(--text-strong)]">English — Law 25</h2>
        <p>Urgences Québec does not require an account. There is no login, no ads, and no sale of personal data.</p>
        <p>
          Saved places, saved doctors, wait-time alerts, language, theme, and the departure checklist stay only on your
          device. They are not uploaded to build a profile.
        </p>
        <p>
          GPS or a postal code is used only to compute distance and drive time. A postal code is sent to our geocoding
          service to find Quebec coordinates. Drive times may use a public routing service; if that fails, the app
          estimates drive time from distance.
        </p>
        <p>
          Wait times come from public Government of Quebec data. News comes from public feeds, with a fallback message if
          a feed is unavailable.
        </p>
        <p>
          Pro purchases are processed by Apple or Google. We do not receive your card number. A local receipt may stay on
          the device so you can restore Pro.
        </p>
      </section>
    </main>
  );
}
