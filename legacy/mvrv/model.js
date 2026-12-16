export function series(rows){
  let mean=0,sum=0
  return rows.map(([date,m,r,s],i)=>{
    const delta=m-mean
    mean+=delta/(i+1)
    sum+=delta*(m-mean)
    const sigma=Math.sqrt(sum/(i+1))
    return {date,m,r,s,sigma,z:sigma?(m-r)/sigma:null,p:m/s,real:r/s,gap:100*(m/r-1)}
  })
}
export function implied({r,sigma,s},z){
  const p=(r+sigma*z)/s
  return Number.isFinite(z)&&sigma>0&&s>0&&r>0&&Number.isFinite(p)&&p>=0?p:null
}
export function low(data,year,end=year+'-12-31'){
  const start=year+'-01-01'
  const window=data.filter(d=>d.date>=start&&d.date<=end&&Number.isFinite(d.z))
  if(window.length!==1+(Date.parse(end)-Date.parse(start))/86400000)return null
  return window.reduce((a,b)=>a.z<=b.z?a:b)
}
