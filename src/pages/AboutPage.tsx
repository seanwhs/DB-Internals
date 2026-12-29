import { Link } from 'react-router-dom';

const box = 'rounded-xl border border-line bg-surface p-5';
const h2 = 'text-xl font-semibold text-ink';
const link = 'text-accent underline';

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 px-4 py-10 leading-relaxed text-ink sm:px-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">About</h1>
        <p className="mt-2 text-muted">What this platform is, who made it, and how it is licensed.</p>
      </header>

      <section className="space-y-3">
        <h2 className={h2}>Mission</h2>
        <p>DB Internals is a free, open-source place to learn how relational databases work, from first tables to production concurrency. It shows the data moving, then explains what happened, why it matters, how to fix it and when to use it.</p>
        <p className="border-l-4 border-accent pl-4 font-medium">See the data move. Understand the trade-off.</p>
        <ul className="flex flex-wrap gap-4">
          <li><Link className={link} to="/">Tracks and lessons</Link></li>
          <li><Link className={link} to="/simulator">Simulator</Link></li>
          <li><Link className={link} to="/playbook">Playbook</Link></li>
          <li><Link className={link} to="/sources">Sources</Link></li>
        </ul>
      </section>

      <section className={box}>
        <h2 className={h2}>Author</h2>
        <p className="mt-2">Sean Wong is an Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified Technical Trainer based in Singapore. He works at the intersection of agentic AI engineering and cybersecurity operations, designing secure, AI-augmented systems for high-stakes environments. Through training in Singapore and regulated industries, he helps engineers and technical leaders move from experimental AI pilots to resilient production systems.</p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Licensing</h2>
        <p>This project is released under the MIT License (see <code>LICENSE</code>), copyright 2026 DB Internals contributors. Third-party libraries keep their own licenses. The colour palette is Catppuccin, also MIT.</p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Safety and responsible use</h2>
        <p>Examples use made-up data. Simulations are scripted illustrations, not a live database. Try SQL on a disposable database first: some statements lock tables, change data or delete it.</p>
        <p>Behaviour differs between engines and versions. Check the documentation for the version you run.</p>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>Your data</h2>
        <p>No account is needed by default. Lesson progress and theme choice are saved in your browser’s local storage.</p>
      </section>
    </div>
  );
}
