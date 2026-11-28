import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { useAnalytics } from '../lib/queries'
import {
  AgreementSection,
  DriversSection,
  GroupsSection,
  Highlights,
  HotTakesSection,
  IngredientsSection,
  RankingSection,
  ScoreCountsSection,
  Stats,
  TasteMapSection,
  TastersSection,
} from './AnalyticsSections'

const TABS = [
  { key: 'ranking', label: 'Ranking' },
  { key: 'tasters', label: 'Tasters' },
  { key: 'ingredients', label: 'Ingredients' },
  { key: 'groups', label: 'Shops & colours' },
] as const
type Tab = (typeof TABS)[number]['key']

export function AnalyticsView({ slug, token }: { slug: string; token: string }) {
  const [minTeas, setMinTeas] = useState(2)
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: Tab = TABS.find((t) => t.key === searchParams.get('tab'))?.key ?? 'ranking'
  const { data, error, isPending } = useAnalytics(slug, token)

  if (isPending) return <p className="muted">Loading…</p>
  if (error) return <p className="error">{error.message}</p>
  if (data.rating_count === 0)
    return <div className="notice">Nothing to analyse yet. Rate a tea and come back.</div>

  return (
    <div className="analytics">
      <Stats data={data} />

      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            className="tab"
            onClick={() => setSearchParams(t.key === 'ranking' ? {} : { tab: t.key }, { replace: true })}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'ranking' && (
        <>
          <Highlights data={data} />
          <RankingSection data={data} />
          <TasteMapSection data={data} />
          <ScoreCountsSection data={data} />
        </>
      )}
      {tab === 'tasters' && (
        <>
          <TastersSection data={data} slug={slug} />
          <DriversSection data={data} />
          {!data.anonymous && <HotTakesSection data={data} />}
          {!data.anonymous && <AgreementSection data={data} />}
        </>
      )}
      {tab === 'ingredients' && <IngredientsSection data={data} minTeas={minTeas} onMinTeas={setMinTeas} />}
      {tab === 'groups' && <GroupsSection data={data} />}
    </div>
  )
}
