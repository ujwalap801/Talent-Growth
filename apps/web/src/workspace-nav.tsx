const pages = [
  ['/app/dashboard', 'Overview'], ['/app/projects', 'Projects'], ['/app/profile', 'Profile'],
  ['/app/skills', 'Skills'], ['/app/portfolio', 'Portfolio'],
  ['/app/portfolio/feedback', 'Feedback'], ['/app/settings', 'Settings'],
] as const;

export function ResponsiveNav({ items, current, label }: {
  items: readonly (readonly [string, string])[]; current: string; label: string;
}) {
  const currentLabel = items.find(([href]) => href === current)?.[1];
  const links = items.map(([href, text]) => <a key={href} className="workspace-link" href={href}
    aria-current={href === current ? 'page' : undefined}>{text}</a>);
  return <>
    <details className="md:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 font-bold">
        <span>{currentLabel ?? label}</span><span className="text-sm font-normal">Menu</span>
      </summary>
      <nav className="mt-2 grid gap-1 border-t border-line pt-2" aria-label={label}>{links}</nav>
    </details>
    <nav className="hidden gap-1 md:grid" aria-label={label}>{links}</nav>
  </>;
}

export function WorkspaceNav({ current }: { current: string }) {
  return <ResponsiveNav items={pages} current={current} label="Workspace" />;
}

