import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#181818] px-6 py-12 text-[#F5F5F5]">
      <article className="mx-auto max-w-2xl space-y-6">
        <Link
          className="ui-focus-ring ui-transition inline-flex h-8 items-center rounded-md border border-[#313131] bg-[#1F1F1F] px-3 button-sm text-[#F5F5F5] hover:bg-[#272727]"
          href="/"
        >
          Back to binder
        </Link>

        <header className="space-y-2 border-b border-[#313131] pb-6">
          <h1 className="heading-4 text-[#F5F5F5]">Privacy policy</h1>
          <p className="caption-2 text-[#A3A3A3]">
            How OPTCG Binder handles your binders, uploaded images, and browsing data.
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Local browser storage</h2>
          <p className="body-6 text-[#A3A3A3]">
            Guest binders and their uploaded Michi art are saved in this browser. Clearing your browser
            data removes guest binders unless you export a JSON backup first. Saved color swatches are
            also stored in this browser.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Account storage</h2>
          <p className="body-6 text-[#A3A3A3]">
            When you edit binders while signed in, we save your layouts and uploaded Michi art
            privately in Supabase so you can open them on other devices. You choose whether to copy
            existing guest binders into your account. If you answer the optional welcome survey, we
            save your answers with your account to understand how people find and use the binder.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Card catalog and matching requests</h2>
          <p className="body-6 text-[#A3A3A3]">
            Searching sets, loading card details, or requesting card suggestions sends only the
            active query or card list on your page to the application API.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Analytics</h2>
          <p className="body-6 text-[#A3A3A3]">
            This site uses Vercel Analytics and PostHog to measure visits, planner usage, and signup
            and onboarding activity, including the survey options people choose.
            PostHog stores a random identifier in your browser to recognize return visits.
            PostHog events exclude email addresses, passwords, binder names, search text, and uploaded images.
          </p>
        </section>
      </article>
    </main>
  );
}
