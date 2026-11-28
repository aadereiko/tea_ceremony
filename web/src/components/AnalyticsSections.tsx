import { lazy, Suspense, type ReactNode } from 'react'
import { Link } from 'react-router'

import { SCORE_FIELDS, type Analytics, type GroupScore, type ScoreField } from '../lib/api'
import { fmt, signed } from '../lib/format'
import { teaColor } from '../lib/icons'
import { Explain } from './Explain'
import { Heading, KindIcon } from './KindIcon'
import { ItemIcon } from './ItemIcon'
import { TeaBadge } from './TeaBadge'

// The chart library is only needed here, so it downloads when someone opens Analytics.
const TasteMap = lazy(() => import('./Charts').then((m) => ({ default: m.TasteMap })))
const Drivers = lazy(() => import('./Charts').then((m) => ({ default: m.Drivers })))
const ScoreCounts = lazy(() => import('./Charts').then((m) => ({ default: m.ScoreCounts })))

export const MIN_TEA_OPTIONS = [1, 2, 3, 4]

type Data = { data: Analytics }
type Tea = Analytics['ranking'][number]

const FIELD_MEANING: Record<string, string> = {
  smell: 'how much they liked the aroma',
  taste: 'how much they enjoyed the flavour',
  finish: 'how pleasant the aftertaste was',
  overall: 'their total verdict',
}

const points = (n: number) => `${fmt(Math.abs(n))} ${Math.abs(n) === 1 ? 'point' : 'points'}`
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function relativeText(value: number | null, who: string, ingredient: string) {
  if (value == null) return `${who} hasn't rated a revealed tea with ${ingredient} yet.`
  if (Math.abs(value) < 0.05) return `${who} scored teas with ${ingredient} exactly as usual.`
  return `${who} scored teas with ${ingredient} ${points(value)} ${value > 0 ? 'above' : 'below'} their own usual Overall score.`
}

function agreementText(gap: number | null) {
  if (gap == null) return 'No tea scored by both yet.'
  if (gap <= 1) return 'Very similar taste.'
  if (gap <= 2.5) return 'Fairly similar taste.'
  return 'Quite different taste.'
}

function Bar({ value, max = 10 }: { value: number | null; max?: number }) {
  const width = value == null ? 0 : Math.max(2, (value / max) * 100)
  return (
    <span className="bar-track" aria-hidden="true">
      <span className="bar" style={{ width: `${width}%` }} />
    </span>
  )
}

function Diverging({ value, limit }: { value: number | null; limit: number }) {
  if (value == null) return <span className="div-track" aria-hidden="true" />
  const half = Math.min(Math.abs(value) / limit, 1) * 50
  return (
    <span className="div-track" aria-hidden="true">
      <span
        className={`div-bar ${value >= 0 ? 'pos' : 'neg'}`}
        style={value >= 0 ? { left: '50%', width: `${half}%` } : { right: '50%', width: `${half}%` }}
      />
    </span>
  )
}

function ChartFallback() {
  return <p className="muted small">Loading the chart…</p>
}

export function Stats({ data }: Data) {
  return (
    <div className="stats">
      <div>
        <Explain title="Teas" text="All teas in this room, including ones whose scores are still hidden.">
          <b>{data.tea_count}</b>
        </Explain>
        <span className="label">Teas</span>
      </div>
      <div>
        <Explain
          title="Revealed ratings"
          text="Scores everyone can see. Analytics only uses these, so hidden scores can't leak through averages."
        >
          <b>{data.rating_count}</b>
        </Explain>
        <span className="label">Revealed ratings</span>
      </div>
      <div>
        <Explain title="Tasters" text="People who have at least one revealed rating.">
          <b>{data.taster_count}</b>
        </Explain>
        <span className="label">Tasters</span>
      </div>
      <div>
        <Explain title="Room average" text="The average of every revealed Overall score in this room.">
          <b>{fmt(data.room_average)}</b>
        </Explain>
        <span className="label">Room average</span>
      </div>
    </div>
  )
}

function maxBy<T>(items: T[], value: (item: T) => number | null): T | undefined {
  let best: T | undefined
  for (const item of items) {
    const v = value(item)
    if (v != null && (best === undefined || v > value(best)!)) best = item
  }
  return best
}

type Highlight = { key: string; label: string; icon: ReactNode; name: string; detail: string }

function teaHighlight(key: string, label: string, tea: Tea | undefined, detail: (t: Tea) => string): Highlight[] {
  return tea ? [{ key, label, icon: <TeaBadge tea={tea} size={22} />, name: tea.name, detail: detail(tea) }] : []
}

function highlights(data: Analytics): Highlight[] {
  // One person's 10 shouldn't win "best aroma", so teas several people scored come first.
  const solid = data.ranking.filter((r) => r.rating_count >= 2)
  const pool = solid.length > 0 ? solid : data.ranking
  const best = (field: ScoreField) => maxBy(pool, (r) => r.average_by_field[field])
  const divisive = maxBy(data.ranking, (r) => r.spread)
  const wanted = maxBy(data.ranking, (r) => (r.buy_again_yes > 0 ? r.buy_again_yes / r.rating_count : null))
  const tasters = data.people.filter((p) => p.rated >= 2)
  const strict = maxBy(tasters, (p) => (p.average_overall == null ? null : -p.average_overall))
  const generous = maxBy(tasters, (p) => p.average_overall)
  // Two people who shared only a couple of teas can match by luck, so prefer pairs with more in common.
  const sharedNeeded = data.agreement.some((a) => a.shared_teas >= 3) ? 3 : 2
  const twins = maxBy(
    data.agreement.filter((a) => a.shared_teas >= sharedNeeded),
    (a) => (a.mean_difference == null ? null : -a.mean_difference),
  )
  const person = (p: Analytics['people'][number]['participant']) => (
    <ItemIcon name={p.icon} colorFrom={p.display_name} size={22} />
  )

  return [
    ...teaHighlight('favourite', 'Favourite', data.ranking[0], (t) => `Fair score ${fmt(t.fair_score)}`),
    ...teaHighlight('smell', 'Best aroma', best('smell'), (t) => `Average Smell ${fmt(t.average_by_field.smell)}`),
    ...teaHighlight('taste', 'Best flavour', best('taste'), (t) => `Average Taste ${fmt(t.average_by_field.taste)}`),
    ...teaHighlight('finish', 'Best finish', best('finish'), (t) => `Average Finish ${fmt(t.average_by_field.finish)}`),
    ...teaHighlight('divisive', 'Splits the room', divisive && divisive.spread! >= 3 ? divisive : undefined, (t) =>
      `${t.spread} points between the highest and lowest score`,
    ),
    ...teaHighlight('wanted', 'Most wanted', wanted, (t) => `${t.buy_again_yes} of ${t.rating_count} would buy it again`),
    ...(strict && generous && strict !== generous
      ? [
          {
            key: 'strict',
            label: 'Strictest taster',
            icon: person(strict.participant),
            name: strict.participant.display_name,
            detail: `Average Overall ${fmt(strict.average_overall)}`,
          },
          {
            key: 'generous',
            label: 'Most generous taster',
            icon: person(generous.participant),
            name: generous.participant.display_name,
            detail: `Average Overall ${fmt(generous.average_overall)}`,
          },
        ]
      : []),
    ...(twins
      ? [
          {
            key: 'twins',
            label: 'Taste twins',
            icon: person(twins.a),
            name: `${twins.a.display_name} & ${twins.b.display_name}`,
            detail: `${fmt(twins.mean_difference)} points apart over ${plural(twins.shared_teas, 'tea')}`,
          },
        ]
      : []),
  ]
}

export function Highlights({ data }: Data) {
  const cards = highlights(data)
  if (cards.length === 0) return null
  return (
    <section className="stack-sm">
      <Heading kind="heart" level={3}>
        Highlights
      </Heading>
      <div className="highlights">
        {cards.map((c) => (
          <div key={c.key} className="highlight">
            <span className="label">{c.label}</span>
            <b className="with-icon">
              {c.icon}
              {c.name}
            </b>
            <span className="muted small">{c.detail}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

export function RankingSection({ data }: Data) {
  return (
    <section className="stack-sm">
      <Heading kind="tea" level={3}>
        Ranking
      </Heading>
      <ol className="ranking">
        {data.ranking.map((r, i) => (
          <li key={r.tasting_id}>
            <span className="pos">{i + 1}</span>
            <span className="grow">
              <b className="with-icon">
                <TeaBadge tea={r} size={20} />
                {r.name}
              </b>
              <span className="muted small">
                {plural(r.rating_count, 'rating')}, average{' '}
                <Explain
                  title="Plain average"
                  text={`The simple average of the ${r.rating_count} Overall ${r.rating_count === 1 ? 'score' : 'scores'} for this tea, before the fair-score adjustment.`}
                >
                  {fmt(r.average_overall)}
                </Explain>
                {r.buy_again_yes > 0 && (
                  <>
                    {' · '}
                    <Explain title="Would buy again" text={`${r.buy_again_yes} of ${r.rating_count} tasters said yes to "Would buy again".`}>
                      {r.buy_again_yes} would buy again
                    </Explain>
                  </>
                )}
              </span>
              <Bar value={r.fair_score} />
            </span>
            <Explain
              className="score"
              title={`Fair score ${fmt(r.fair_score)}`}
              text={`The tea's ${plural(r.rating_count, 'score')} plus ${data.prior_votes} pretend votes at the room average (${fmt(data.room_average)}), averaged. The teas are sorted by this, so one lucky 10 can't beat several 9s.`}
            >
              {fmt(r.fair_score)}
            </Explain>
          </li>
        ))}
      </ol>
      <p className="muted small">
        Ranked by a fair score: every tea counts as if it also had {data.prior_votes} extra votes at the room's average (
        {fmt(data.room_average)}). One 10 can't beat several 9s, and the more people rate a tea, the closer its fair score
        gets to its plain average. <Link to="/docs/analytics#fair-ranking">How it works</Link>
      </p>
    </section>
  )
}

export function TasteMapSection({ data }: Data) {
  return (
    <section className="stack-sm keep-together">
      <Heading kind="chart" level={3}>
        Taste map
      </Heading>
      <p className="muted small">
        Each dot is a tea, in its brew colour, with its place in the ranking. Further right means a better fair score.
        Higher up means the tasters disagreed more. <Link to="/docs/analytics#taste-map">How it works</Link>
      </p>
      <Suspense fallback={<ChartFallback />}>
        <TasteMap ranking={data.ranking} />
      </Suspense>
    </section>
  )
}

export function ScoreCountsSection({ data }: Data) {
  return (
    <section className="stack-sm keep-together">
      <Heading kind="chart" level={3}>
        Scores given
      </Heading>
      <p className="muted small">
        How often each Overall score was given. Bunched on the right means a happy room; spread out means strong opinions.{' '}
        <Link to="/docs/analytics#scores-given">How it works</Link>
      </p>
      <Suspense fallback={<ChartFallback />}>
        <ScoreCounts counts={data.overall_counts} />
      </Suspense>
    </section>
  )
}

export function TastersSection({ data, slug, pdfLinks = true }: Data & { slug: string; pdfLinks?: boolean }) {
  if (data.anonymous)
    return (
      <div className="notice small">
        This room rates anonymously, so the per-person tables, hot takes and “who agrees” are hidden.
      </div>
    )
  return (
    <section className="stack-sm">
      <Heading kind="person" level={3}>
        Each taster
      </Heading>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Taster</th>
              <th>
                <Explain title="Rated" text="How many revealed teas this person scored.">
                  Rated
                </Explain>
              </th>
              {SCORE_FIELDS.map((f) => (
                <th key={f}>
                  <Explain title={`Average ${f}`} text={`The average ${f} score each person gave: ${FIELD_MEANING[f]}, from 0 to 10.`}>
                    {f}
                  </Explain>
                </th>
              ))}
              {pdfLinks && <th aria-label="Notes" />}
            </tr>
          </thead>
          <tbody>
            {data.people.map((p) => (
              <tr key={p.participant.id}>
                <td>
                  <span className="with-icon">
                    <ItemIcon name={p.participant.icon} colorFrom={p.participant.display_name} size={18} />
                    {p.participant.display_name}
                  </span>
                </td>
                <td>{p.rated}</td>
                {SCORE_FIELDS.map((f) => (
                  <td key={f}>
                    {p.average_by_field[f] == null ? (
                      '–'
                    ) : (
                      <Explain
                        title={`${p.participant.display_name}'s average ${f}`}
                        text={`Over ${plural(p.rated, 'tea')}. Higher than the others means a more generous ${f} scorer.`}
                      >
                        {fmt(p.average_by_field[f])}
                      </Explain>
                    )}
                  </td>
                ))}
                {pdfLinks && (
                  <td>
                    {p.rated > 0 && (
                      <Link
                        to={`/r/${slug}/notes?who=${p.participant.id}&print=1`}
                        className="table-link"
                        aria-label={`Notes by ${p.participant.display_name} as PDF`}
                      >
                        PDF
                      </Link>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Average score each person gives. A low average means a strict taster.</p>
    </section>
  )
}

export function DriversSection({ data }: Data) {
  return (
    <section className="stack-sm keep-together">
      <Heading kind="chart" level={3}>
        What drives Overall
      </Heading>
      <p className="muted small">
        How closely each score moves together with Overall, from −1 to 1. Near 1 means it's what that person cares about
        most. Needs at least {data.min_driver_teas} rated teas.{' '}
        <Link to="/docs/analytics#what-drives-overall">How it works</Link>
      </p>
      <Suspense fallback={<ChartFallback />}>
        <Drivers drivers={data.drivers} minTeas={data.min_driver_teas} />
      </Suspense>
    </section>
  )
}

export function HotTakesSection({ data }: Data) {
  if (data.hot_takes.length === 0) return null
  const takes = [...data.hot_takes].sort(
    (x, y) => Math.abs(y.score - y.others_average) - Math.abs(x.score - x.others_average),
  )
  return (
    <section className="stack-sm keep-together">
      <Heading kind="person" level={3}>
        Hot takes
      </Heading>
      <p className="muted small">
        For each taster, the tea where their Overall score was furthest from everyone else's.{' '}
        <Link to="/docs/analytics#hot-takes">How it works</Link>
      </p>
      <ul className="agreement hot-takes">
        {takes.map((t) => {
          const gap = t.score - t.others_average
          return (
            <li key={t.participant.id}>
              <span className="with-icon">
                <ItemIcon name={t.participant.icon} colorFrom={t.participant.display_name} size={18} />
                <span>
                  {t.participant.display_name} {gap > 0 ? 'loved' : 'disliked'}{' '}
                  <span className="with-icon inline">
                    <TeaBadge tea={{ name: t.tea, icon: t.icon, color: t.color }} size={16} />
                    <b>{t.tea}</b>
                  </span>
                </span>
              </span>
              <span className="muted small">
                <Explain
                  title={`${signed(gap)} against the others`}
                  text={`${t.participant.display_name} gave it ${t.score}. Everyone else gave it ${fmt(t.others_average)} on average.`}
                >
                  gave {t.score}, the others {fmt(t.others_average)}
                </Explain>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function AgreementSection({ data }: Data) {
  const pairs = data.agreement
    .filter((a) => a.shared_teas > 0)
    .sort((x, y) => (x.mean_difference ?? 99) - (y.mean_difference ?? 99))
  if (pairs.length === 0) return null
  return (
    <section className="stack-sm">
      <Heading kind="heart" level={3}>
        Who agrees
      </Heading>
      <ul className="agreement">
        {pairs.map((a) => (
          <li key={`${a.a.id}-${a.b.id}`}>
            <span>
              {a.a.display_name} & {a.b.display_name}
            </span>
            <span className="muted small">
              <Explain
                title={`${fmt(a.mean_difference)} points apart`}
                text={`On the ${plural(a.shared_teas, 'tea')} both scored, their Overall scores differ by this much on average. ${agreementText(a.mean_difference)}`}
              >
                {fmt(a.mean_difference)} points apart
              </Explain>{' '}
              on average · {a.shared_teas} shared
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function IngredientsSection({
  data,
  minTeas,
  onMinTeas,
}: Data & { minTeas: number; onMinTeas?: (n: number) => void }) {
  const ingredients = data.ingredients.filter((i) => i.teas >= minTeas)
  const limit = Math.max(2, ...ingredients.map((i) => Math.abs(i.relative_all ?? 0)))
  return (
    <section className="stack-sm">
      <div className="row-between">
        <Heading kind="ingredient" level={3}>
          Ingredients
        </Heading>
        {onMinTeas ? (
          <label className="inline-select">
            <span className="muted small">In at least</span>
            <select value={minTeas} onChange={(e) => onMinTeas(Number(e.target.value))}>
              {MIN_TEA_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {plural(n, 'tea')}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="muted small">In at least {plural(minTeas, 'tea')}</span>
        )}
      </div>
      <p className="muted small">
        {data.anonymous
          ? "How teas with each ingredient scored compared with each taster's usual Overall score, averaged over everyone."
          : "How teas with each ingredient scored compared with each person's usual Overall score. +1.5 means those teas got 1.5 points more than that person's average."}
      </p>
      {ingredients.length === 0 ? (
        <div className="notice">No ingredient appears in {plural(minTeas, 'rated tea')} yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="ingr-table">
            <thead>
              <tr>
                <th>Ingredient</th>
                <th>
                  <Explain title="Teas" text="How many revealed teas contain this ingredient.">
                    Teas
                  </Explain>
                </th>
                {data.people.map((p) => (
                  <th key={p.participant.id}>
                    <ItemIcon name={p.participant.icon} colorFrom={p.participant.display_name} label={p.participant.display_name} />
                  </th>
                ))}
                <th>
                  <Explain title="All" text="Everyone's differences from their own usual score, averaged together.">
                    All
                  </Explain>
                </th>
                <th className="wide" />
              </tr>
            </thead>
            <tbody>
              {ingredients.map((i) => (
                <tr key={i.ingredient}>
                  <td>{i.ingredient}</td>
                  <td>{i.teas}</td>
                  {data.people.map((p) => (
                    <td key={p.participant.id}>
                      <Explain
                        title={`${p.participant.display_name} and ${i.ingredient}`}
                        text={relativeText(i.relative_by_person[p.participant.id] ?? null, p.participant.display_name, i.ingredient)}
                      >
                        {signed(i.relative_by_person[p.participant.id])}
                      </Explain>
                    </td>
                  ))}
                  <td className="strong">
                    <Explain title={`Everyone and ${i.ingredient}`} text={relativeText(i.relative_all, 'On average, the group', i.ingredient)}>
                      {signed(i.relative_all)}
                    </Explain>
                  </td>
                  <td className="wide">
                    <Diverging value={i.relative_all} limit={limit} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function GroupTable({ groups, label, name }: { groups: GroupScore[]; label: string; name: (g: GroupScore) => ReactNode }) {
  return (
    <div className="table-wrap">
      <table className="group-table">
        <thead>
          <tr>
            <th>{label}</th>
            <th>Teas</th>
            <th>
              <Explain
                title="Average"
                text="Each tea's plain average, averaged again. A tea that many people rated counts the same as one that few rated."
              >
                Average
              </Explain>
            </th>
            <th>Best tea</th>
            <th className="wide" />
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.label}>
              <td>{name(g)}</td>
              <td>{g.teas}</td>
              <td className="strong">{fmt(g.average_overall)}</td>
              <td>{g.best_tea}</td>
              <td className="wide">
                <Bar value={g.average_overall} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function GroupsSection({ data }: Data) {
  if (data.by_shop.length === 0 && data.by_color.length === 0)
    return <div className="notice">Reveal a few teas with a shop or a brew colour to compare them.</div>
  return (
    <>
      {data.by_shop.length > 0 && (
        <section className="stack-sm keep-together">
          <Heading kind="shop" level={3}>
            Shops
          </Heading>
          <p className="muted small">
            How the teas from each shop scored. With one or two teas, it says more about those teas than the shop.{' '}
            <Link to="/docs/analytics#shops-and-colours">How it works</Link>
          </p>
          <GroupTable
            groups={data.by_shop}
            label="Shop"
            name={(g) => (
              <span className="with-icon">
                <KindIcon kind="shop" size={16} />
                {g.label}
              </span>
            )}
          />
        </section>
      )}
      {data.by_color.length > 0 && (
        <section className="stack-sm keep-together">
          <Heading kind="tea" level={3}>
            Brew colours
          </Heading>
          <p className="muted small">
            The brew colour roughly tells the kind of tea: pale for white tea, gold for green tea, copper for black tea,
            ruby for herbal tea.
          </p>
          <GroupTable
            groups={data.by_color}
            label="Colour"
            name={(g) => (
              <span className="with-icon">
                <span className="color-dot" style={{ background: teaColor(g.label)?.hex }} aria-hidden="true" />
                {teaColor(g.label)?.name ?? g.label}
              </span>
            )}
          />
        </section>
      )}
    </>
  )
}
