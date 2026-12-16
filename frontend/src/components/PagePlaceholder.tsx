// What an empty route shows until its owner builds the page. Delete it from your page when you start.

interface PagePlaceholderProps {
  ticket: string
  owner: string
  designScreen: string
  day: string
}

export function PagePlaceholder({ ticket, owner, designScreen, day }: PagePlaceholderProps) {
  const facts = [
    ['Ticket', ticket],
    ['Owner', owner],
    ['When', day],
    ['Design screen', designScreen],
  ]

  return (
    <section className="flex flex-col items-start gap-4 rounded-card border border-dashed border-line-strong bg-paper p-8">
      <span className="inline-grid grid-cols-[7px_7px] gap-[3px]" aria-hidden="true">
        <i className="block size-[7px] rounded-[2px] bg-accent" />
        <i className="block size-[7px] rounded-[2px] bg-accent opacity-55" />
        <i className="col-start-2 block size-[7px] rounded-[2px] bg-accent" />
      </span>
      <h2 className="text-xl font-bold text-heading">This page is coming soon</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-[15px]">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
