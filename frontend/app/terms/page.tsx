import Link from "next/link";

export default function TermsPage() {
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
          <h1 className="heading-4 text-[#F5F5F5]">Terms of use</h1>
          <p className="caption-2 text-[#A3A3A3]">
            Basic terms for using OPTCG Binder.
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Fan project notice</h2>
          <p className="body-6 text-[#A3A3A3]">
            OPTCG Binder is an independent fan tool for planning One Piece Trading Card Game
            binders. Card artwork and One Piece intellectual property belong to Eiichiro Oda,
            Bandai, Shonen Jump, and Viz Media.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Pricing and availability</h2>
          <p className="body-6 text-[#A3A3A3]">
            Market prices shown in the planner are estimates for reference only and may change
            without notice. The tool is provided as is with no warranty.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="title-2 text-[#F5F5F5]">Your content</h2>
          <p className="body-6 text-[#A3A3A3]">
            You are responsible for any custom images you upload as Michi art and for keeping
            exported backups of binders you wish to keep long term.
          </p>
        </section>
      </article>
    </main>
  );
}
