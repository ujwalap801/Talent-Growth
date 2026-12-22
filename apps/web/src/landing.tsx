const samples = [
  { name: 'Maya Rao', profession: 'Science teacher', project: 'Classroom Water Quality Lab', summary: 'Students compared water samples and recorded field observations.' },
  { name: 'Leena Shah', profession: 'Photographer', project: 'A Local Market in Portraits', summary: 'A photo series documenting independent vendors and their daily work.' },
  { name: 'Arjun Mehta', profession: 'Marketing professional', project: 'Community Workshop Campaign', summary: 'A campaign brief, creative tests, and a review of sign-up results.' },
];

export function Landing() {
  return <main className="mx-auto max-w-6xl px-6 pb-16">
    <section className="grid items-center gap-10 py-10 md:grid-cols-[1.15fr_1fr] md:py-20">
      <div>
        <h1 className="font-display text-5xl leading-[0.95] font-semibold sm:text-7xl">Your best work deserves to be seen.</h1>
        <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">Start with a project you already did. TalentGrowth helps you turn the evidence into a case study you can edit, approve, and share.</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a className="account-button inline-block" href="/register">Create your portfolio</a>
          <a href="#sample-work" className="font-bold text-brand underline">View an example</a>
        </div>
      </div>
      <article className="reading-hero rounded-[1.25rem] p-5 text-white sm:p-9">
        <p className="text-sm font-bold">Sample case study</p>
        <h2 className="mt-5 font-display text-4xl font-semibold">{samples[0].project}</h2>
        <p className="mt-3">{samples[0].name} · {samples[0].profession}</p>
        <hr className="my-5 border-white/25" />
        <p className="leading-relaxed">{samples[0].summary}</p>
        <section className="mt-6 rounded-xl bg-white p-4 text-ink sm:p-5">
          <p className="text-sm font-bold text-brand">Lesson planning · Source page 1</p>
          <blockquote className="mt-2 font-display text-xl">“Compare water samples and record qualitative observations.”</blockquote>
        </section>
      </article>
    </section>
    <section id="sample-work" className="scroll-mt-6 border-t border-line py-10">
      <h2 className="mb-5 font-display text-4xl font-semibold">Sample work</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {samples.map(sample => <article className="workspace-panel" key={sample.project}>
          <p className="text-sm font-bold text-brand">{sample.profession}</p>
          <h3 className="mt-2 font-display text-2xl font-semibold">{sample.project}</h3>
          <p className="mt-2 text-muted">{sample.summary}</p>
        </article>)}
      </div>
    </section>
    <section className="border-t border-line pt-8">
      <h2 className="font-display text-3xl font-semibold">From project to portfolio</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        <li className="workspace-panel"><strong>Document the work</strong><p className="mt-2 text-muted">Record the context, your contribution, and the outcome.</p></li>
        <li className="workspace-panel"><strong>Review the evidence</strong><p className="mt-2 text-muted">Check suggested skills and edit your case study.</p></li>
        <li className="workspace-panel"><strong>Choose what to publish</strong><p className="mt-2 text-muted">Preview the approved work before sharing your public link.</p></li>
      </ul>
    </section>
  </main>;
}
