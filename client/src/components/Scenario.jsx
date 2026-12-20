export default function Scenario({ kickerId, priceId, subId, detailId, fieldLabel, field, slider, zeroLabel, resetLabel }) {
  return (
    <section className="answer" aria-label="Price scenario">
      <div aria-live="polite">
        <p className="answer-kicker" id={kickerId}></p>
        <p className="answer-px num" id={priceId}></p>
        <p className="answer-sub" id={subId}></p>
        <p className="answer-detail" id={detailId}></p>
      </div>
      <div className="slider-block">
        <div className="slider-label">
          <label htmlFor="target">{fieldLabel}</label>
          <span>{field}</span>
        </div>
        <div className="slider-wrap">{slider}</div>
        <div className="slider-ends">
          <span id="min"></span>
          <button id="zero" type="button">{zeroLabel}</button>
          <span id="max"></span>
        </div>
        <button className="reset" id="reset-gap" type="button">{resetLabel}</button>
      </div>
    </section>
  )
}
