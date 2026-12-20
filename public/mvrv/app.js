import {renderComparison,renderQuote,scenarioChange} from '../shared/comparison.js'
import {referenceLows,renderLows} from '../shared/year-lows.js'
import {ink, signColor, signGradient} from '../shared/palette.js'
import {applyWheelZoom, bindChartGestures, sliceSpan} from '../shared/zoom.js'
let markLow, yearly
const $ = (id) => document.getElementById(id);

let bootEl, appEl, slider, ticksEl, plotEl, baseCanvas, overlayCanvas, tipEl
let mountId = 0

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const state = {
  series: null,
  live: null,
  points: [],
  items: [],
  selectedLow: null,
  z: -0.36,
  hover: null,
  fails: 0,
};

const view = {};

function fmtZ(z, digits = 2) {
  const n = Math.abs(z).toFixed(digits);
  if (z < 0) return "−" + n;
  if (z > 0) return "+" + n;
  return Number(0).toFixed(digits);
}

function fmtPx(n) {
  if (!(n > 0)) return "—";
  if (n >= 1000) return "$" + Math.round(n).toLocaleString("en-US");
  if (n >= 100) return "$" + n.toFixed(0);
  if (n >= 1) return "$" + n.toFixed(2);
  return "$" + n.toFixed(4);
}

function fmtCap(n) {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e12) return sign + "$" + (a / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return sign + "$" + (a / 1e9).toFixed(1) + "B";
  if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(1) + "M";
  if (a >= 1e3) return sign + "$" + (a / 1e3).toFixed(0) + "K";
  return sign + "$" + Math.round(a).toLocaleString("en-US");
}

function fmtCapFine(n) {
  const a = Math.abs(n);
  if (a >= 1e12) return "$" + (a / 1e12).toFixed(3) + "T";
  if (a >= 1e9) return "$" + (a / 1e9).toFixed(1) + "B";
  return fmtCap(n);
}

function fmtPct(frac) {
  return (Math.abs(frac) * 100).toFixed(1) + "%";
}

function monthDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const base = `${MONTHS[m - 1]} ${d}`;
  return y === new Date().getUTCFullYear() ? base : `${base}, ${y}`;
}

function longDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS_LONG[m - 1]} ${d}, ${y}`;
}

function parseDay(iso) {
  return Date.parse(iso + "T00:00:00Z");
}

function zoneName(z) {
  if (z >= 7) return "Top zone";
  if (z >= 5) return "Elevated";
  if (z > 0.1) return "Above realized";
  if (z >= -0.1) return "Near realized value";
  return "Below realized";
}

function zoneColor(z) {
  return signColor(z)
}

function implied(z) {
  const { realizedCap, std, supply } = state.live;
  return (realizedCap + z * std) / supply;
}

let range='All'
let span={start:0,end:Infinity}
let syncScroll = () => {}
let followLive=false
const money=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'})
const shortDate=d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})

function setRange(next){
  range=next
  state.hover=null
  tipEl.hidden=true
  if(!state.points.length || next==='All') span={start:0,end:Infinity}
  else {
    const start=new Date(state.series.dailyAsOf)
    start.setUTCFullYear(start.getUTCFullYear()-parseInt(next))
    const cutoff=start.toISOString().slice(0,10)
    const index=state.points.findIndex(p=>p.t>=cutoff)
    span={start:index<0?0:index,end:Infinity}
  }
  for(const b of $('ranges').children)b.setAttribute('aria-pressed',b.textContent===range)
  paintBase()
  hideTip()
}

function onWheel(event){
  if(!state.points.length || !view.plot) return
  const count=state.points.length
  const end=Math.min(count, Number.isFinite(span.end)?span.end:count)
  const next=applyWheelZoom(event,{
    plotLeft:view.plot.l,
    plotRight:view.width-view.plot.l-view.plot.w,
    count,
    start:Math.min(span.start, Math.max(0,end-2)),
    end,
  })
  if(!next) return
  span={start:next.start, end:next.end>=count?Infinity:next.end}
  range=''
  state.hover=null
  tipEl.hidden=true
  for(const b of $('ranges').children) b.setAttribute('aria-pressed','false')
  paintBase()
  paintOverlay()
}

function displayPoints() {
  const pts=sliceSpan(state.points, span)
  const pinned=!Number.isFinite(span.end) || span.end>=state.points.length
  const live = state.live;
  if (!live || !pinned) return pts;
  const point = {
    t: live.date,
    price: live.price,
    z: live.z,
    mc: live.marketCap,
    rc: live.realizedCap,
    mvrv: live.mvrv,
    live: true,
  };
  if (!pts.length) return [point];
  if (pts[pts.length - 1].t >= point.t) {
    const prev = pts[pts.length - 1];
    return pts.slice(0, -1).concat({ ...prev, ...point, live: true });
  }
  return pts.concat(point);
}

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function buildYearlyLows() {
  const daily = state.points.map(p=>({...p,date:p.t}))
  yearly = referenceLows(daily,p=>p.z)
  state.items = yearly.filter(row=>row.point).map(row=>({...row.point,year:Number(row.year),name:row.label}))
  markLow = renderLows(yearly,false,point=>selectItem(state.items.find(item=>item.date===point.date)))
  slider.min = String(Math.floor((Math.min(-0.7,...state.items.map(item=>item.z))-0.08)*20)/20)
  slider.max = String(Math.ceil(Math.max(...state.series.z)))
  $("min").textContent=slider.min
  $("max").textContent="+"+slider.max
  buildTicks()
  syncPressed()
}

function buildTicks() {
  ticksEl.replaceChildren();
  const min = Number(slider.min);
  const max = Number(slider.max);
  for (const item of state.items) {
    const tick = document.createElement("i");
    const pct = ((item.z - min) / (max - min)) * 100;
    tick.style.left = `${pct}%`;
    tick.dataset.date = item.date;
    ticksEl.append(tick);
  }
  const zero = document.createElement("i");
  zero.style.left = `${((0 - min) / (max - min)) * 100}%`;
  zero.className = "on";
  ticksEl.append(zero);
}

function syncPressed() {
  const selected = state.selectedLow;
  markLow?.(selected?.date)
  for (const tick of ticksEl.querySelectorAll("i[data-date]")) {
    tick.classList.toggle("on", Boolean(selected && tick.dataset.date === selected.date));
  }
}

function matchItem(z) {
  let best = null;
  let distance = 0.008;
  for (const item of state.items) {
    const gap = Math.abs(item.z - z);
    if (gap < distance) {
      distance = gap;
      best = item;
    }
  }
  return best;
}

function selectItem(item) {
  followLive=false
  if(range!=='All' && item.date<view.pts[0].t)setRange('All')
  state.selectedLow = item;
  state.z = item.z;
  slider.value = String(item.z);
  syncPressed();
  renderAnswer();
  paintOverlay();
}

function onSlider() {
  followLive=false
  state.z = Number(slider.value);
  const item = matchItem(state.z);
  if (item) {
    state.selectedLow = item;
    state.z = item.z;
  } else {
    state.selectedLow = null;
  }
  syncPressed();
  renderAnswer();
  paintOverlay();
}

function setTarget(z,reset=false){
  followLive=reset
  state.selectedLow=null
  state.z=z
  syncPressed()
  renderAnswer()
  paintOverlay()
}

function renderAnswer() {
  const live=state.live
  if(followLive)state.z=live.z
  const z=state.z
  const price=followLive?live.price:implied(z)
  const valid=Number.isFinite(price)&&price>=0
  const low=state.selectedLow
  $('answer-kicker').textContent=low?'At the '+low.name+' yearly low':followLive?'Current BTC price':'Implied BTC price'
  $('answer-px').textContent=valid?money(price):'Unavailable'
  $('answer-sub').textContent=valid?scenarioChange(price,live.price,live.spotLive):'Enter a Z-score that gives a nonnegative price.'
  $('answer-detail').textContent=low?shortDate(low.date)+' · BTC '+money(low.price)+' · Z-score '+fmtZ(low.z):'Realized price · '+money(live.realizedPrice)
  if(document.activeElement!==$('target'))$('target').value=Number.isFinite(z)?z.toFixed(3):''
  if(valid && (z<Number(slider.min)||z>Number(slider.max))){
    slider.min=String(Math.min(Number(slider.min),Math.floor(z)))
    slider.max=String(Math.max(Number(slider.max),Math.ceil(z)))
    $("min").textContent=slider.min
    $("max").textContent="+"+slider.max
    buildTicks()
  }
  slider.value=valid?String(z):'0' 
  slider.setAttribute('aria-valuetext',valid?fmtZ(z,3)+', '+money(price):'Unavailable')
}

function renderLive() {
  const live = state.live;
  renderComparison(live.price, live.realizedPrice);
  const when=renderQuote(live,live.prevClose,shortDate(live.dailyAsOf),shortDate(live.dailyAsOf))

  $("now-z").textContent = fmtZ(live.z, 2);
  if (!state.hover) {
    $("readout-z").textContent = fmtZ(live.z, 2);
    $("readout-z").style.color = zoneColor(live.z);
    $("readout-k").textContent = zoneName(live.z);
  }
  $("asof").textContent = live.spotLive
    ? `Spot ${when} · close ${monthDay(live.dailyAsOf)}`
    : `Close ${monthDay(live.dailyAsOf)}`;
  document.title = `BTC ${fmtPx(live.price)} · Z ${fmtZ(live.z, 2)}`;
  renderAnswer();
}

function renderMethod() {
  const series = state.series;
  const last = series.last;
  const root = $("method");
  root.replaceChildren();

  const formula = el("code", "formula", "Z = (market cap − realized cap) / σ(market cap)");
  root.append(formula);

  const source = el("p");
  source.append("Daily market cap, MVRV, supply, and price come from the ");
  const link = el("a", null, "Coin Metrics community API");
  link.href = "https://docs.coinmetrics.io/network-data/network-data-overview/market/market-capitalization";
  link.target = "_blank";
  link.rel = "noreferrer";
  source.append(link);
  source.append(". Realized cap is market cap divided by MVRV. The deviation is the population standard deviation of every daily market cap from ");
  source.append(longDate(series.historyFrom));
  source.append(" through the latest close. The live point multiplies the latest supply by the spot price and leaves realized cap and the deviation unchanged.");
  root.append(source);

  const close = el("p");
  close.textContent =
    `Close of ${longDate(last.t)}: market cap ${fmtCapFine(last.mc)}, MVRV ${last.mvrv.toFixed(3)}×, ` +
    `realized cap ${fmtCapFine(last.rc)}, deviation ${fmtCapFine(series.std)}, ` +
    `Z ${fmtZ(last.z, 3)}. Supply ${Math.round(series.supply).toLocaleString("en-US")} BTC. ` +
    `A target price for a chosen Z holds realized cap and the deviation fixed: ` +
    `(realized cap + Z × deviation) ÷ supply. It is the price that would print that reading on today’s cost basis, not a forecast.`;
  root.append(close);

}

function fit(canvas) {
  const width = plotEl.clientWidth;
  const height = plotEl.clientHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { width, height, dpr };
}

function layout(width) {
  const narrow = width < 560;
  const pad = {
    l: narrow ? 46 : 62,
    r: narrow ? 28 : 36,
    t: 14,
    b: 32,
  };
  return {
    l: pad.l,
    r: width - pad.r,
    t: pad.t,
    b: plotEl.clientHeight - pad.b,
    w: width - pad.l - pad.r,
    h: plotEl.clientHeight - pad.t - pad.b,
  };
}

function niceLogTicks(min, max) {
  const ticks = [];
  const k0 = Math.ceil(Math.log10(min));
  const k1 = Math.floor(Math.log10(max));
  for (let k = k0; k <= k1; k += 1) ticks.push(10 ** k);
  if(ticks.length<2){
    const step=10**Math.floor(Math.log10((max-min)/3))
    const multiple=Math.ceil((max-min)/5/step)*step
    return Array.from({length:6},(_,i)=>(Math.ceil(min/multiple)+i)*multiple).filter(v=>v<max)
  }
  return ticks;
}

function axisMoney(value) {
  if (value >= 1e12) return "$" + value / 1e12 + "T";
  if (value >= 1e9) return "$" + value / 1e9 + "B";
  if (value >= 1e6) return "$" + value / 1e6 + "M";
  if (value >= 1e3) return "$" + value / 1e3 + "K";
  return "$" + value;
}

function paintBase() {
  if(!state.series || !baseCanvas?.isConnected)return;
  syncScroll()
  const pts = displayPoints();
  if (!pts.length) return;
  const { width, height, dpr } = fit(baseCanvas);
  fit(overlayCanvas);
  if (width < 20 || height < 20) return;
  const plot = layout(width);
  const ctx = baseCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.setLineDash([]);

  let capLo = Infinity;
  let capHi = 0;
  let zLo = -1;
  for (const point of pts) {
    capLo = Math.min(capLo, point.mc, point.rc);
    capHi = Math.max(capHi, point.mc, point.rc);
    if (point.z < zLo) zLo = point.z;
  }
  const zMin = Math.min(-1, Math.floor((zLo - 0.05) * 2) / 2);
  const zMax = Math.max(10,Math.ceil(Math.max(...pts.map(p=>p.z))));
  const capMin = 10 ** (Math.log10(capLo) - 0.12);
  const capMax = 10 ** (Math.log10(capHi) + 0.08);
  const t0 = parseDay(pts[0].t);
  const t1 = parseDay(pts[pts.length - 1].t);

  const xOf = (iso) => {
    const u = t1 === t0 ? 0 : (parseDay(iso) - t0) / (t1 - t0);
    return plot.l + u * plot.w;
  };
  const yZ = (z) => {
    const clamped = Math.max(zMin, Math.min(zMax, z));
    return plot.b - ((clamped - zMin) / (zMax - zMin)) * plot.h;
  };
  const yCap = (value) => {
    const u = (Math.log(value) - Math.log(capMin)) / (Math.log(capMax) - Math.log(capMin));
    return plot.b - u * plot.h;
  };

  view.plot = plot;
  view.xOf = xOf;
  view.yZ = yZ;
  view.yCap = yCap;
  view.pts = pts;
  view.width = width;
  view.height = height;
  view.dpr = dpr;

  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.l, plot.t, plot.w, plot.h);
  ctx.clip();

  const band = (z0, z1, fill) => {
    const y0 = yZ(z0);
    const y1 = yZ(z1);
    ctx.fillStyle = fill;
    ctx.fillRect(plot.l, Math.min(y0, y1), plot.w, Math.abs(y1 - y0));
  };
  band(0, zMax, "rgba(117, 214, 166, 0.08)");
  band(zMin, 0, "rgba(250, 156, 145, 0.1)");

  ctx.lineWidth = 1;
  ctx.strokeStyle = ink.grid;
  ctx.setLineDash([]);
  for (const z of [0, 2, 4, 6, 8, 10]) {
    const y = yZ(z);
    ctx.beginPath();
    ctx.moveTo(plot.l, y);
    ctx.lineTo(plot.l + plot.w, y);
    ctx.stroke();
  }

  const endYear = Number(pts[pts.length - 1].t.slice(0, 4));
  ctx.strokeStyle = ink.grid;
  for (let year = 2012; year <= endYear; year += 2) {
    const x = xOf(`${year}-01-01`);
    if (x < plot.l || x > plot.l + plot.w) continue;
    ctx.beginPath();
    ctx.moveTo(x, plot.t);
    ctx.lineTo(x, plot.b);
    ctx.stroke();
  }

  ctx.setLineDash([2, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(171, 163, 145, 0.45)";
  for (const z of [7, 9.15, -0.72, 0.22]) {
    const y = yZ(z);
    ctx.beginPath();
    ctx.moveTo(plot.l, y);
    ctx.lineTo(plot.l + plot.w, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = ink.zero;
  ctx.beginPath();
  ctx.moveTo(plot.l, yZ(0));
  ctx.lineTo(plot.l + plot.w, yZ(0));
  ctx.stroke();

  const strokeSeries = (key, color, widthPx) => {
    ctx.beginPath();
    ctx.strokeStyle = key === "z" ? signGradient(ctx, yZ(0), plot.t, plot.b) : color;
    ctx.lineWidth = widthPx;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    pts.forEach((point, index) => {
      const x = xOf(point.t);
      const y = key === "z" ? yZ(point.z) : yCap(point[key]);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  strokeSeries("rc", ink.series, 1.7);
  strokeSeries("mc", ink.price, 1.7);
  strokeSeries("z", ink.up, 1.45);

  for (const item of state.items) {
    ctx.beginPath();
    ctx.fillStyle = signColor(item.z);
    ctx.arc(xOf(item.date), yZ(item.z), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const last = pts[pts.length - 1];
  ctx.beginPath();
  ctx.fillStyle = signColor(last.z);
  ctx.arc(xOf(last.t), yZ(last.z), 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = ink.card;
  ctx.stroke();

  ctx.restore();

  ctx.font = "11px IBM Plex Sans, sans-serif";
  ctx.fillStyle = ink.label;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const tick of niceLogTicks(capMin, capMax)) {
    const y = yCap(tick);
    if (y < plot.t + 8 || y > plot.b - 8) continue;
    ctx.fillText(axisMoney(tick), plot.l - 8, y);
  }
  ctx.textAlign = "left";
  for (const z of [-1, 0, 2, 4, 6, 8, 10]) {
    if (z < zMin || z > zMax) continue;
    ctx.fillText(String(z), plot.l + plot.w + 8, yZ(z));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const count=Math.max(2,Math.floor(plot.w/78))
  for(let i=0;i<=count;i++){
    const time=new Date(t0+(t1-t0)*i/count)
    const options=(t1-t0)/86400000>365.25*6?{year:'numeric'}:{month:'short',year:'2-digit'}
    ctx.fillText(time.toLocaleDateString('en-US',{...options,timeZone:'UTC'}),plot.l+plot.w*i/count,plot.b+8)
  }
}

function paintOverlay() {
  if (!view.plot || !overlayCanvas?.isConnected) return;
  const { plot, xOf, yZ, yCap, pts, width, height, dpr } = view;
  const ctx = overlayCanvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  if(!Number.isFinite(state.z))return;
  const y = yZ(state.z);
  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.l, plot.t, plot.w, plot.h);
  ctx.clip();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = signColor(state.z);
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(plot.l, y);
  ctx.lineTo(plot.l + plot.w, y);
  ctx.stroke();
  ctx.setLineDash([]);

  const visibleLow = state.selectedLow && state.selectedLow.date >= pts[0].t;
  const label = state.selectedLow
    ? `${state.selectedLow.name}  ${fmtZ(state.selectedLow.z, 2)}`
    : fmtZ(state.z, 2);
  ctx.font = "12px IBM Plex Sans, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(label).width;
  let lx = plot.l + 10;
  if (visibleLow) {
    lx = view.xOf(state.selectedLow.date) + 12;
    if (lx + tw + 16 > plot.l + plot.w) lx = view.xOf(state.selectedLow.date) - tw - 20;
  }
  const ly = y - 18 < plot.t ? y + 6 : y - 18;
  ctx.fillStyle = ink.card;
  ctx.fillRect(lx, ly, tw + 12, 16);
  ctx.fillStyle = signColor(state.z);
  ctx.fillText(label, lx + 6, ly + 8);

  if (visibleLow) {
    ctx.beginPath();
    ctx.strokeStyle = signColor(state.selectedLow.z);
    ctx.lineWidth = 1.5;
    ctx.arc(xOf(state.selectedLow.date), yZ(state.selectedLow.z), 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (state.hover != null) {
    const point = pts[state.hover];
    const hx = xOf(point.t);
    ctx.strokeStyle = ink.hover;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx, plot.t);
    ctx.lineTo(hx, plot.b);
    ctx.stroke();
    const dot = (dy, color) => {
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(hx, dy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink.card;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };
    dot(yCap(point.rc), ink.series);
    dot(yCap(point.mc), ink.price);
    dot(yZ(point.z), signColor(point.z));
  }
  ctx.restore();
}

function positionTip(point, clientX, clientY) {
  const rect = plotEl.getBoundingClientRect();
  tipEl.replaceChildren();
  const title = el("div", "tip-date", point.live ? `${longDate(point.t)} · live` : longDate(point.t));
  tipEl.append(title);
  const rows = [
    ["Z-score", fmtZ(point.z, 3)],
    ["Price", fmtPx(point.price)],
    ["MVRV", point.mvrv.toFixed(2) + "×"],
    ["Market cap", fmtCap(point.mc)],
    ["Realized cap", fmtCap(point.rc)],
  ];
  for (const [name, value] of rows) {
    const row = el("div", "tip-row");
    row.append(el("span", null, name), el("span", "num", value));
    tipEl.append(row);
  }
  tipEl.hidden = false;
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const tipW = tipEl.offsetWidth;
  const tipH = tipEl.offsetHeight;
  let left = x + 16;
  if (left + tipW > rect.width - 8) left = x - tipW - 16;
  let top = y - tipH - 12;
  if (top < 8) top = y + 18;
  tipEl.style.left = `${Math.max(8, left)}px`;
  tipEl.style.top = `${Math.max(8, top)}px`;

  $("readout-z").textContent = fmtZ(point.z, 2);
  $("readout-z").style.color = zoneColor(point.z);
  $("readout-k").textContent = point.live ? "Live" : longDate(point.t);
}

function hideTip() {
  state.hover = null;
  tipEl.hidden = true;
  if (state.live) {
    $("readout-z").textContent = fmtZ(state.live.z, 2);
    $("readout-z").style.color = zoneColor(state.live.z);
    $("readout-k").textContent = zoneName(state.live.z);
  }
  paintOverlay();
}

function nearest(clientX) {
  const rect = plotEl.getBoundingClientRect();
  const x = clientX - rect.left;
  const pts = view.pts;
  if (!pts || x < view.plot.l || x > view.plot.l + view.plot.w) return -1;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const d = Math.abs(view.xOf(pts[i].t) - x);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function onMove(event) {
  if (!view.pts) return;
  const index = nearest(event.clientX);
  if (index < 0) {
    if (state.hover != null) hideTip();
    return;
  }
  state.hover = index;
  positionTip(view.pts[index], event.clientX, event.clientY);
  paintOverlay();
}

function onClick(event) {
  if (!view.pts) return;
  const rect = plotEl.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  let best = null;
  let bestD = 18 * 18;
  for (const item of state.items) {
    const dx = view.xOf(item.date) - x;
    const dy = view.yZ(item.z) - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  if (best) selectItem(best);
}

function showApp() {
  bootEl.hidden = true;
  appEl.hidden = false;
}

function failBoot(message) {
  bootEl.replaceChildren();
  bootEl.append(message + " ");
  const button = el("button", null, "Retry");
  button.type = "button";
  button.addEventListener("click", () => {
    bootEl.textContent = "Loading Bitcoin’s on-chain series…";
    boot();
  });
  bootEl.append(button);
}

async function boot() {
  const id = mountId
  try {
    const [series, live] = await Promise.all([getJSON("/api/series"), getJSON("/api/live")]);
    if (id !== mountId) return
    state.series = series;
    state.live = live;
    state.points = series.t.map((t, i) => ({
      t,
      price: series.price[i],
      z: series.z[i],
      mc: series.mc[i],
      rc: series.rc[i],
      mvrv: series.mvrv[i],
    }));
    buildYearlyLows();
    const preferred = state.items.find((item) => item.year === 2022) || state.items[state.items.length - 1];
    showApp();
    renderMethod();
    renderLive();
    requestAnimationFrame(() => {
      if (id !== mountId) return
      paintBase();
      if (preferred) selectItem(preferred);
      else paintOverlay();
    });
  } catch (error) {
    if (id !== mountId) return
    failBoot("The series didn’t load.");
    console.error(error);
  }
}

async function poll() {
  if (!state.series) return;
  const id = mountId
  try {
    const live = await getJSON("/api/live");
    if (id !== mountId) return
    state.fails = 0;
    $("status").textContent = "";
    const previous = state.series && state.series.dailyAsOf;
    state.live = live;
    if (previous && live.dailyAsOf !== previous) {
      const series = await getJSON("/api/series");
      state.series = series;
      state.points = series.t.map((t, i) => ({
        t,
        price: series.price[i],
        z: series.z[i],
        mc: series.mc[i],
        rc: series.rc[i],
        mvrv: series.mvrv[i],
      }));
      buildYearlyLows();
      renderMethod();
      if (state.selectedLow) {
        const fresh = state.items.find(item=>item.year===state.selectedLow.year)
        if (fresh) selectItem(fresh)
      }
    }
    renderLive();
    paintBase();
    paintOverlay();
  } catch (error) {
    if (id !== mountId) return
    state.fails += 1;
    if (state.fails > 2) $("status").textContent = "Live price paused. Showing the last value.";
    console.error(error);
  }
}

export function mountMvrv() {
  mountId += 1
  const id = mountId
  bootEl = $("boot")
  appEl = $("app")
  slider = $("z")
  ticksEl = $("ticks")
  plotEl = $("plot")
  baseCanvas = $("base")
  overlayCanvas = $("overlay")
  tipEl = $("tip")
  state.series = null
  state.live = null
  state.points = []
  state.items = []
  state.selectedLow = null
  state.z = -0.36
  state.hover = null
  state.fails = 0
  range = "All"
  span = { start: 0, end: Infinity }
  followLive = false
  view.plot = null

  const ranges = $("ranges")
  const target = $("target")
  const zero = $("zero")
  const reset = $("reset-gap")
  ranges.onclick = (event) => {
    if (event.target.matches("button")) setRange(event.target.textContent)
  }
  target.oninput = (event) => setTarget(event.target.valueAsNumber)
  zero.onclick = () => setTarget(0)
  reset.onclick = () => setTarget(state.live.z, true)
  slider.addEventListener("input", onSlider)
  plotEl.addEventListener("wheel", onWheel, { passive: false })
  const ungesture = bindChartGestures(plotEl, {
    geometry() {
      if (!view.plot || !view.width) return null
      return {
        plotLeft: view.plot.l,
        plotRight: view.width - view.plot.l - view.plot.w,
      }
    },
    readSpan() {
      const count = state.points.length
      if (count < 2) return null
      const end = Math.min(count, Number.isFinite(span.end) ? span.end : count)
      return { count, start: Math.min(span.start, Math.max(0, end - 2)), end }
    },
    writeSpan(next) {
      const count = state.points.length
      span = { start: next.start, end: next.end >= count ? Infinity : next.end }
      range = ''
      state.hover = null
      tipEl.hidden = true
      for (const button of $('ranges').children) button.setAttribute('aria-pressed', 'false')
      paintBase()
      paintOverlay()
    },
    reset() { setRange('All') },
    hover: onMove,
    leave: hideTip,
    select: onClick,
  })
  syncScroll = ungesture.sync
  const observer = new ResizeObserver(() => {
    paintBase()
    paintOverlay()
  })
  observer.observe(plotEl)
  const timer = setInterval(poll, 5000)
  document.fonts.ready.then(() => {
    if (id !== mountId || !state.points.length) return
    paintBase()
    paintOverlay()
  })
  boot()
  return () => {
    mountId += 1
    clearInterval(timer)
    observer.disconnect()
    slider.removeEventListener("input", onSlider)
    plotEl.removeEventListener("wheel", onWheel)
    ungesture()
    syncScroll = () => {}
    ranges.onclick = null
    target.oninput = null
    zero.onclick = null
    reset.onclick = null
  }
}
