import Link from "next/link";
import styles from "./privacy.module.css";

// Static, user-identical content. Prerender at build time and regenerate at most
// once a day (ISR); a content edit + redeploy also produces a fresh prerender.
// The rendered HTML is served directly from cache instead of re-rendering per
// request. See middleware.js for this route's nonce-free, CDN-cacheable CSP.
export const dynamic = "force-static";
export const revalidate = 86400; // 24h

export const metadata = {
  title: "Privacy Policy — Calories",
  description:
    "How the Calories app collects, uses, stores, and protects your data.",
};

const CONTACT_EMAIL = "joblessduo18@gmail.com";
const LAST_UPDATED = "December 23, 2026";

export default function PrivacyPolicy() {
  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <Link href="/" className={styles.back}>
          ← Back to app
        </Link>

        <h1 className={styles.title}>Privacy Policy</h1>
        <p className={styles.updated}>Last updated: {LAST_UPDATED}</p>

        <p className={styles.lead}>
          Calories (&ldquo;the app&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) is a
          personal calorie and macro tracker. This policy explains what
          information we collect, how we use it, and the choices you have. We
          only collect what the app needs to work, and we do not sell your data.
        </p>

        <section className={styles.section}>
          <h2>Information we collect</h2>
          <ul>
            <li>
              <strong>Account information.</strong> When you sign in with Google,
              we receive your name, email address, and profile photo from your
              Google account to create and identify your account.
            </li>
            <li>
              <strong>Body profile.</strong> Details you enter to calculate your
              goals and suggestions — age, sex, height, weight, activity level,
              weight goal, and whether you eat meat or eggs.
            </li>
            <li>
              <strong>Food logs.</strong> The meals and food entries you record
              in the app, and your conversations with the AI meal logger.
            </li>
            <li>
              <strong>Meal photos.</strong> If you use the AI photo-scan feature,
              a reduced copy of the image is sent to Google&rsquo;s Gemini API to
              identify the food. We don&rsquo;t store the photo.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>How we use your information</h2>
          <p>
            We use your information solely to provide the app&rsquo;s features:
            calculating your calorie and macro goals, displaying your daily and
            historical intake, and saving your logs so they
            sync across your devices. We do not use your data for advertising and
            we do not sell or rent it to anyone.
          </p>
        </section>

        <section className={styles.section}>
          <h2>How your data is stored</h2>
          <p>
            Your account and logs are stored using Google Firebase
            (Firebase Authentication and Cloud Firestore), operated by Google.
            Access is protected by authentication and server-side security rules,
            so each user can only read and write their own data.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Third-party services</h2>
          <ul>
            <li>
              <strong>Google Firebase</strong> — authentication and database
              storage. See{" "}
              <a
                href="https://firebase.google.com/support/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Firebase&rsquo;s privacy and security information
              </a>
              .
            </li>
            <li>
              <strong>Google Gemini API</strong> — used when you scan a meal
              photo, chat with the assistant, or describe a meal the app
              can&rsquo;t work out on your device. We send the photo or message,
              recent messages in that chat, the time of day, and your calorie and
              macro totals and goals with your diet preference. We don&rsquo;t send your name,
              email, age, height or weight. See the{" "}
              <a
                href="https://ai.google.dev/gemini-api/terms"
                target="_blank"
                rel="noopener noreferrer"
              >
                Gemini API terms
              </a>
              .
            </li>
            <li>
              <strong>Open Food Facts</strong> — used to look up nutrition data
              from barcodes and food searches. Only the barcode or search term is
              sent; no personal information about you is shared.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>Data retention and deletion</h2>
          <p>
            Your data is kept while your account is active. You can delete
            individual food entries at any time within the app.
            To delete your account and everything in it, open Settings and choose
            &ldquo;Delete account&rdquo;. This removes your food log, custom
            foods, saved meals, chat history, settings and sign-in straight away.
            If you can&rsquo;t get into the app, email us at{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and we will
            do it for you.
          </p>
          <p>
            We keep a daily count of AI requests per account to prevent abuse. It
            is deleted with your account. If you use the demo, its data stays in
            your browser and never reaches us.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Children&rsquo;s privacy</h2>
          <p>
            The app is not directed to children under 13, and we do not knowingly
            collect personal information from children under 13.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Changes to this policy</h2>
          <p>
            We may update this policy from time to time. Material changes will be
            reflected by updating the &ldquo;Last updated&rdquo; date above.
          </p>
        </section>

        <section className={styles.section}>
          <h2>Contact</h2>
          <p>
            Questions about this policy or your data? Email{" "}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </section>

        <p className={styles.footer}>
          Calories — Daily Nutrition Tracker · {CONTACT_EMAIL}
        </p>
      </div>
    </main>
  );
}
