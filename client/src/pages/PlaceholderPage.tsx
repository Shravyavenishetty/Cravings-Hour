import { Card, PageHeader } from '../components/ui';

export function PlaceholderPage({
  title,
  phase,
  description,
  features,
}: {
  title: string;
  phase: string;
  description: string;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} subtitle={`Planned for ${phase}`} />
      <Card>
        <p className="text-ink-700">{description}</p>
        <h2 className="mt-6 text-sm font-semibold uppercase tracking-wide text-ink-500">Included in this module</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {features.map((feature) => (
            <li key={feature} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-ink-700">
              {feature}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
