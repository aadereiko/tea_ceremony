import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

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
} from '../components/AnalyticsSections'
import { ItemIcon } from '../components/ItemIcon'
import { Leaf } from '../components/Leaf'
import { api } from '../lib/api'
import { useAnalytics } from '../lib/queries'
import { tokenFor } from '../lib/sessions'

// Ingredients in a single tea are mostly noise, and the paper has no filter to hide them.
const REPORT_MIN_TEAS = 2

export function AnalyticsReportPage() {
  const slug = (useParams().slug ?? '').toLowerCase()
  const [searchParams] = useSearchParams()
  const token = tokenFor(slug)
  const printed = useRef(false)
  const [chartsLoaded, setChartsLoaded] = useState(false)

  const room = useQuery({ queryKey: ['room', slug], queryFn: () => api.room(slug, token!), enabled: !!token })
  const analytics = useAnalytics(slug, token)
  const info = room.data?.room
  const data = analytics.data
  const ready = room.isSuccess && analytics.isSuccess && chartsLoaded

  useEffect(() => {
    import('../components/Charts').then(() => setChartsLoaded(true))
  }, [])

  useEffect(() => {
    if (!info) return
    document.title = `${info.name} – Analytics`
    return () => {
      document.title = 'Tea Ceremony'
    }
  }, [info])

  useEffect(() => {
    if (ready && searchParams.get('print') === '1' && !printed.current) {
      printed.current = true
      // The charts measure their box and draw a moment after the page renders, so printing
      // straight away would leave them blank.
      setTimeout(() => window.print(), 600)
    }
  }, [ready, searchParams])

  if (!token)
    return (
      <main className="wrap narrow">
        <p className="muted">Join this room first.</p>
        <Link to={`/r/${slug}`} className="back-link">
          ‹ Back to the room
        </Link>
      </main>
    )
  const error = room.error ?? analytics.error
  if (error) return <main className="wrap"><p className="error">{error.message}</p></main>
  if (!info || !data) return <main className="wrap"><p className="muted">Preparing the report…</p></main>

  return (
    <main className="notes-page">
      <div className="notes-toolbar no-print">
        <Link to={`/r/${slug}/analytics`} className="back-link">
          ‹ Back to analytics
        </Link>
        <button className="primary small" onClick={() => window.print()} disabled={!ready}>
          Save as PDF
        </button>
      </div>

      <article className="notes-sheet report-sheet">
        <header className="notes-head">
          <span className="notes-brand">
            <Leaf size={16} />
            Tea Ceremony
          </span>
          <div className="notes-title">
            <ItemIcon name={info.icon} colorFrom={info.name} badge size={30} />
            <div>
              <h1>{info.name}: analytics</h1>
              <p className="notes-meta">
                <span>{new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                <span>{info.participants.length} tasters</span>
              </p>
            </div>
          </div>
        </header>

        {data.rating_count === 0 ? (
          <p className="notes-empty">Nothing to analyse yet. Rate a tea and come back.</p>
        ) : (
          <div className="analytics">
            <Stats data={data} />
            <Highlights data={data} />
            <RankingSection data={data} />
            <TasteMapSection data={data} />
            <ScoreCountsSection data={data} />
            <TastersSection data={data} slug={slug} pdfLinks={false} />
            <DriversSection data={data} />
            {!data.anonymous && <HotTakesSection data={data} />}
            {!data.anonymous && <AgreementSection data={data} />}
            <IngredientsSection data={data} minTeas={REPORT_MIN_TEAS} />
            <GroupsSection data={data} />
          </div>
        )}

        <p className="notes-footnote">
          Only teas whose scores are revealed are counted. Numbers explained at{' '}
          {window.location.host}/docs/analytics.
        </p>
      </article>
    </main>
  )
}
