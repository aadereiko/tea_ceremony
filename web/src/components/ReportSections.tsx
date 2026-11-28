import { lazy, Suspense } from 'react'

import { type Analytics, type GroupScore } from '../lib/api'
import { fmt, signed } from '../lib/format'
import { teaColor } from '../lib/icons'
import { Heading, KindIcon } from './KindIcon'
import { ItemIcon } from './ItemIcon'
import { TeaBadge } from './TeaBadge'

const TasteMap = lazy(() => import('./Charts').then((m) => ({ default: m.TasteMap })))
const ScoreCounts = lazy(() => import('./Charts').then((m) => ({ default: m.ScoreCounts })))

type Data = { data: Analytics }
type Person = Analytics['people'][number]['participant']

const DRIVER_FIELDS = ['smell', 'taste', 'finish'] as const
const LABEL: Record<string, string> = { smell: 'Smell', taste: 'Taste', finish: 'Finish', overall: 'Overall' }

const tint = (color: string, strength: number) =>
  `color-mix(in srgb, ${color} ${Math.round(Math.min(Math.max(strength, 0), 1) * 70)}%, transparent)`

// Green for "liked more than usual", red for less. Beyond ±2 points the colour stops getting darker,
// so one extreme value doesn't wash out all the others.
const divergingBg = (value: number | null) =>
  value == null ? undefined : tint(value >= 0 ? 'var(--pos)' : 'var(--neg)', Math.abs(value) / 2)

function Who({ person, size = 16 }: { person: Person; size?: number }) {
  return (
    <span className="with-icon report-who">
      <ItemIcon name={person.icon} colorFrom={person.display_name} size={size} />
      {person.display_name}
    </span>
  )
}

function Vertical({ children }: { children: React.ReactNode }) {
  return <span className="vertical">{children}</span>
}

function Intro({ children }: { children: React.ReactNode }) {
  return <p className="muted small report-intro">{children}</p>
}

export function ReportRanking({ data }: Data) {
  return (
    <section className="report-block keep-together">
      <Heading kind="tea" level={3}>
        Ranking
      </Heading>
      <Intro>
        Sorted by fair score: each tea's Overall scores plus {data.prior_votes} pretend votes at the room average (
        {fmt(data.room_average)}), so a tea that one person loved can't beat a tea that many people liked.
      </Intro>
      <table className="report-table">
        <thead>
          <tr>
            <th>#</th>
            <th className="left">Tea</th>
            <th>Ratings</th>
            <th>Smell</th>
            <th>Taste</th>
            <th>Finish</th>
            <th>Overall</th>
            <th>Would buy</th>
            <th className="left wide">Fair score</th>
          </tr>
        </thead>
        <tbody>
          {data.ranking.map((r, i) => (
            <tr key={r.tasting_id}>
              <td className="muted strong">{i + 1}</td>
              <td className="left">
                <span className="with-icon">
                  <TeaBadge tea={r} size={16} />
                  <span>
                    <b>{r.name}</b>
                    {teaColor(r.color) && <small className="muted block">{teaColor(r.color)!.name}</small>}
                  </span>
                </span>
              </td>
              <td>{r.rating_count}</td>
              <td>{fmt(r.average_by_field.smell)}</td>
              <td>{fmt(r.average_by_field.taste)}</td>
              <td>{fmt(r.average_by_field.finish)}</td>
              <td>{fmt(r.average_overall)}</td>
              <td>
                {r.buy_again_yes}/{r.rating_count}
              </td>
              <td className="left wide">
                <span className="fair">
                  <b>{fmt(r.fair_score)}</b>
                  <span className="bar-track">
                    <span className="bar" style={{ width: `${((r.fair_score ?? 0) / 10) * 100}%` }} />
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function ReportCharts({ data }: Data) {
  const spreadCount = data.ranking.filter((r) => r.spread !== null).length
  return (
    <section className="report-block report-columns keep-together">
      <div>
        <Heading kind="chart" level={3}>
          Taste map
        </Heading>
        <Intro>
          Each dot is a tea, numbered by its place in the ranking. Right means a better fair score; higher up means the
          tasters disagreed more.
        </Intro>
        {spreadCount > 0 && (
          <Suspense fallback={null}>
            <TasteMap ranking={data.ranking} />
          </Suspense>
        )}
      </div>
      <div>
        <Heading kind="chart" level={3}>
          Scores given
        </Heading>
        <Intro>How many times each Overall score was given.</Intro>
        <Suspense fallback={null}>
          <ScoreCounts counts={data.overall_counts} />
        </Suspense>
      </div>
    </section>
  )
}

function topField(correlation: Record<string, number | null>) {
  const known = DRIVER_FIELDS.filter((f) => correlation[f] != null)
  if (known.length === 0) return null
  return known.reduce((a, b) => (correlation[b]! > correlation[a]! ? b : a))
}

export function ReportTasters({ data }: Data) {
  if (data.anonymous) return null
  const driverOf = new Map(data.drivers.map((d) => [d.participant?.id ?? 'all', d]))
  const takeOf = new Map(data.hot_takes.map((t) => [t.participant.id, t]))
  const everyone = driverOf.get('all')
  const people = data.people.filter((p) => p.rated > 0).sort((a, b) => (b.average_overall ?? 0) - (a.average_overall ?? 0))

  const driverCells = (correlation: Record<string, number | null> | undefined) => {
    const top = correlation ? topField(correlation) : null
    return DRIVER_FIELDS.map((f) => {
      const value = correlation?.[f] ?? null
      return (
        <td key={f} className={f === top ? 'strong' : undefined} style={{ background: value == null ? undefined : tint('var(--pos)', value) }}>
          {value == null ? '–' : value.toFixed(2)}
        </td>
      )
    })
  }

  return (
    <section className="report-block">
      <Heading kind="person" level={3}>
        Tasters
      </Heading>
      <Intro>
        Average scores per person, most generous first. <b>Overall moves with</b> shows, from −1 to 1, how closely each
        score rises and falls with that person's Overall: the darkest cell is what they care about most (needs{' '}
        {data.min_driver_teas} rated teas). <b>Hot take</b> is the tea where they disagreed most with everyone else.
      </Intro>
      <table className="report-table">
        <thead>
          <tr>
            <th rowSpan={2} className="left">
              Taster
            </th>
            <th rowSpan={2}>Rated</th>
            <th colSpan={4} className="group">
              Average score
            </th>
            <th colSpan={3} className="group">
              Overall moves with
            </th>
            <th rowSpan={2} className="left">
              Hot take
            </th>
          </tr>
          <tr>
            {['smell', 'taste', 'finish', 'overall'].map((f) => (
              <th key={f}>{LABEL[f]}</th>
            ))}
            {DRIVER_FIELDS.map((f) => (
              <th key={f}>{LABEL[f]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {people.map((p) => {
            const take = takeOf.get(p.participant.id)
            return (
              <tr key={p.participant.id}>
                <td className="left">
                  <Who person={p.participant} />
                </td>
                <td>{p.rated}</td>
                {(['smell', 'taste', 'finish', 'overall'] as const).map((f) => (
                  <td key={f} className={f === 'overall' ? 'strong' : undefined}>
                    {fmt(p.average_by_field[f])}
                  </td>
                ))}
                {driverCells(driverOf.get(p.participant.id)?.correlation)}
                <td className="left small">
                  {take ? (
                    <span className="with-icon">
                      <span className={take.score > take.others_average ? 'pos-text' : 'neg-text'}>
                        {take.score > take.others_average ? 'loved' : 'disliked'}
                      </span>
                      <TeaBadge tea={{ name: take.tea, icon: take.icon, color: take.color }} size={12} />
                      <span>
                        {take.tea}{' '}
                        <span className="muted">
                          ({take.score} vs {fmt(take.others_average)})
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="muted">agrees with the room</span>
                  )}
                </td>
              </tr>
            )
          })}
          {everyone && (
            <tr className="total">
              <td className="left">
                <b>Everyone</b>
              </td>
              <td>{data.rating_count}</td>
              <td colSpan={3} />
              <td className="strong">{fmt(data.room_average)}</td>
              {driverCells(everyone.correlation)}
              <td />
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}

// A pair needs a few teas in common before their gap says anything about taste.
const MIN_SHARED = 3

export function ReportAgreement({ data }: Data) {
  if (data.anonymous) return null
  const people = data.people.filter((p) => p.rated > 0).map((p) => p.participant)
  if (people.length < 2) return null
  const gap = new Map<string, { shared: number; diff: number | null }>()
  for (const a of data.agreement) {
    gap.set(`${a.a.id}|${a.b.id}`, { shared: a.shared_teas, diff: a.mean_difference })
    gap.set(`${a.b.id}|${a.a.id}`, { shared: a.shared_teas, diff: a.mean_difference })
  }
  const solid = data.agreement.filter((a) => a.shared_teas >= MIN_SHARED && a.mean_difference != null)
  const sorted = [...solid].sort((x, y) => x.mean_difference! - y.mean_difference!)
  const closest = sorted.slice(0, 5)
  const furthest = sorted.slice(-5).reverse()

  return (
    <section className="report-block keep-together">
      <Heading kind="heart" level={3}>
        Who agrees
      </Heading>
      <Intro>
        How many points apart two people's Overall scores are, on average, over the teas both rated. Green means similar
        taste. Pairs with fewer than {MIN_SHARED} teas in common are greyed out.
      </Intro>
      <div className="report-columns">
        <table className="report-table matrix">
          <thead>
            <tr>
              <th />
              {people.map((p) => (
                <th key={p.id}>
                  <Vertical>{p.display_name}</Vertical>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {people.map((row) => (
              <tr key={row.id}>
                <th className="left">
                  <Who person={row} size={14} />
                </th>
                {people.map((col) => {
                  if (col.id === row.id) return <td key={col.id} className="self" />
                  const cell = gap.get(`${row.id}|${col.id}`)
                  const weak = !cell || cell.diff == null || cell.shared < MIN_SHARED
                  return (
                    <td
                      key={col.id}
                      className={weak ? 'weak' : undefined}
                      style={weak ? undefined : { background: tint(cell!.diff! <= 1.2 ? 'var(--pos)' : 'var(--neg)', cell!.diff! <= 1.2 ? 1 - cell!.diff! / 1.5 : (cell!.diff! - 1.2) / 1.5) }}
                    >
                      {cell?.diff == null ? '' : fmt(cell.diff)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="pair-lists">
          <div>
            <span className="label">Most similar taste</span>
            <ol>
              {closest.map((a) => (
                <li key={`${a.a.id}-${a.b.id}`}>
                  {a.a.display_name} & {a.b.display_name}{' '}
                  <span className="muted">
                    {fmt(a.mean_difference)} apart · {a.shared_teas} teas
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <span className="label">Most different taste</span>
            <ol>
              {furthest.map((a) => (
                <li key={`${a.a.id}-${a.b.id}`}>
                  {a.a.display_name} & {a.b.display_name}{' '}
                  <span className="muted">
                    {fmt(a.mean_difference)} apart · {a.shared_teas} teas
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}

export function ReportIngredients({ data, minTeas }: Data & { minTeas: number }) {
  const ingredients = data.ingredients.filter((i) => i.teas >= minTeas)
  const people = data.anonymous ? [] : data.people.filter((p) => p.rated > 0).map((p) => p.participant)
  if (ingredients.length === 0) return null
  return (
    <section className="report-block keep-together">
      <Heading kind="ingredient" level={3}>
        Ingredients
      </Heading>
      <Intro>
        Ingredients found in at least {minTeas} teas. Each number compares teas with that ingredient to the person's own
        usual Overall score: +1.0 means one point higher than usual. Green is liked more, red less.
      </Intro>
      <table className="report-table heat">
        <thead>
          <tr>
            <th className="left">Ingredient</th>
            <th>Teas</th>
            <th>All</th>
            {people.map((p) => (
              <th key={p.id}>
                <Vertical>{p.display_name}</Vertical>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ingredients.map((i) => (
            <tr key={i.ingredient}>
              <td className="left">{i.ingredient}</td>
              <td>{i.teas}</td>
              <td className="strong" style={{ background: divergingBg(i.relative_all) }}>
                {signed(i.relative_all)}
              </td>
              {people.map((p) => {
                const value = i.relative_by_person[p.id] ?? null
                return (
                  <td key={p.id} style={{ background: divergingBg(value) }}>
                    {value == null ? '' : signed(value)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function GroupTable({ groups, label, name }: { groups: GroupScore[]; label: string; name: (g: GroupScore) => React.ReactNode }) {
  return (
    <table className="report-table">
      <thead>
        <tr>
          <th className="left">{label}</th>
          <th>Teas</th>
          <th>Average</th>
          <th className="left">Best tea</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <tr key={g.label}>
            <td className="left">{name(g)}</td>
            <td>{g.teas}</td>
            <td className="strong">{fmt(g.average_overall)}</td>
            <td className="left">{g.best_tea}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ReportGroups({ data }: Data) {
  if (data.by_shop.length === 0 && data.by_color.length === 0) return null
  return (
    <section className="report-block report-columns keep-together">
      {data.by_shop.length > 0 && (
        <div>
          <Heading kind="shop" level={3}>
            Shops
          </Heading>
          <Intro>Each tea's average, averaged per shop. With one or two teas it says more about the teas than the shop.</Intro>
          <GroupTable
            groups={data.by_shop}
            label="Shop"
            name={(g) => (
              <span className="with-icon">
                <KindIcon kind="shop" size={14} />
                {g.label}
              </span>
            )}
          />
        </div>
      )}
      {data.by_color.length > 0 && (
        <div>
          <Heading kind="tea" level={3}>
            Brew colours
          </Heading>
          <Intro>Roughly the kind of tea: pale for white, gold for green, copper for black, ruby for herbal.</Intro>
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
        </div>
      )}
    </section>
  )
}
