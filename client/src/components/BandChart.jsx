import { ChartCard } from './ChartCard.jsx'
import { Legend } from './Legend.jsx'

export default function BandChart({ title, note, noteId, controls, todayId, listId, listLabel, detailId, legendId, legendLabel }) {
  return (
    <ChartCard title={title} note={note} noteId={noteId} controls={controls}>
      <p className="today-range" id={todayId}></p>
      <div className="hist" id={listId} role="list" aria-label={listLabel}></div>
      <p className="hist-detail" id={detailId}></p>
      <Legend id={legendId} label={legendLabel} />
    </ChartCard>
  )
}
