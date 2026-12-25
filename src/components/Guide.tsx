import type { Guide as Content } from "../lib/guide";

/** How it works and common questions, for people who don't know AuraSend yet. */
export function Guide({ title, content }: { title: string; content: Content }) {
  return (
    <div className="mt-10 space-y-10">
      <section aria-labelledby="how" className="space-y-4">
        <h2 id="how" className="text-2xl font-extrabold tracking-tight">{title}</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {content.steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl bg-white p-5 ring-1 ring-line">
              <span aria-hidden className="mb-3 grid h-8 w-8 place-items-center rounded-full bg-flash/10 text-sm font-extrabold text-flash-dark">{i + 1}</span>
              <h3 className="font-bold">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="questions" className="mx-auto max-w-3xl space-y-4">
        <h2 id="questions" className="text-2xl font-extrabold tracking-tight">Common questions</h2>
        <div className="divide-y divide-line rounded-2xl bg-white px-5 ring-1 ring-line">
          {content.questions.map(({ q, a }) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-bold [&::-webkit-details-marker]:hidden">
                <h3>{q}</h3>
                <span aria-hidden className="text-xl leading-none text-muted transition group-open:rotate-45">+</span>
              </summary>
              <p className="pb-4 text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
