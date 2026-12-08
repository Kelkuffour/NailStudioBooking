import { useEffect, useRef, useState, type ReactNode } from 'react'
// Slotted wiring (no design changes): photos bundled into the page, and bookings kept in the
// same store her dashboard reads.
import hero from './nails/hero.webp'
import shot0 from './nails/work-0.webp'
import shot1 from './nails/work-1.webp'
import shot2 from './nails/work-2.webp'
import shot3 from './nails/work-3.webp'
import shot4 from './nails/work-4.webp'
import shot5 from './nails/work-5.webp'
import { BUSINESSES, type Booking } from '../data'
import { useStore, getState, freshState, getBusiness, addBooking, setStatus } from '../lib/store'
const shots = [shot0, shot1, shot2, shot3, shot4, shot5]
const SLUG = BUSINESSES[0].slug
const SERVICE_IDS = ['hz-a1','hz-a2','hz-a3','hz-a4','hz-a5','hz-a6','hz-s1','hz-s2','hz-s3','hz-s4','hz-s5']

const groups = ['Application', 'Stick-ons']
const services = ([
  ['Short',90,130,'An everyday set with just a little length.'],['Medium',105,150,'A little more length without getting in the way.'],['Long',120,170,'A longer set with more room for nail art.'],['XL',135,190,'An extra-long set that makes a statement.'],['2XL',150,220,'Our longest set, made for a bold look.'],['Toes with French',75,120,'A neat toe set finished with French tips.'],
  ['Short',45,80,'A ready-to-wear set at an easy everyday length.'],['Medium',60,100,'A ready-to-wear set with a little extra length.'],['Long',75,120,'A long ready-to-wear set with room for art.'],['Plain stick-on toes',30,50,'A simple, clean stick-on set for your toes.'],['Stick-on with French',60,75,'A stick-on set finished with classic French tips.'],
] as const).map(([name,min,price,desc],i)=>({name,min,price,desc,group:groups[i<6?0:1]}))
const shapes = ['Square','Round','Coffin','Almond','Stiletto']
const extras = [['French tips',5],['3D gel',5],['3D flower',10],['Polka dot or cheetah print',3],['Blooming gel',4],['Line art',3],['Airbrush',5],['Cat eye',5],['Chrome',5],['Nail pigment',3],['Polish',5],['Charms',0]] as const
const policies = [['Deposit','A non-refundable deposit of GH₵50 is required to secure your appointment. It is deducted from the total cost of your service.'],['Confirmation and cancellations','Please confirm your name, date and time for your appointment. Cancellations or rescheduling must be made at least 24 hours before your appointment.'],['Late arrivals','Arriving more than 20 minutes late will incur a GH₵50 late fee or may result in cancellation without refund.'],['Attendance','Please attend your appointment alone, unless an escort is absolutely necessary.'],['Services','All booked services must be completed as scheduled. No reductions or partial services once the appointment begins.'],['Press-on nail orders','Press-on orders take 3–7 days to complete. Express orders are available at an additional cost. Payment confirms your order.'],['Please read before paying','Kindly read these policies carefully before making any deposit or payment.']]
const work = ['Soft French','Pink blooms','Chocolate detail','Lavender chrome','Glazed tips','Cherry gloss']
const periods = [['Morning',[540,585,630,675]],['Afternoon',[720,765,810,855,900,945]],['Evening',[960,990,1020,1050,1080]]] as const
type Selection = {service:number; shape:number; extras:number[]}
type Status = 'Pending'|'Confirmed'|'Cancelled'
type Entry = Selection & {day:number; time:number; name:string; phone:string; code:string; status:Status}
type Wait = Pick<Entry,'day'|'name'|'phone'|'service'>
type Page = 'welcome'|'studio'|'gallery'|'time'|'review'|'sent'|'owner'
const money = (n:number)=>`GH₵${n}`
const length = (n:number)=>n<60?`${n} min`:`${Math.floor(n/60)} hr${n%60?` ${n%60}`:''}`
const label = (i:number)=>`${services[i].name} · ${services[i].group}`
const total = (s:Selection)=>services[s.service].price+(s.shape>2?10:0)+s.extras.reduce((n,i)=>n+extras[i][1],0)
const date = (n:number,opts:Intl.DateTimeFormatOptions={weekday:'long',day:'numeric',month:'long'})=>new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'Africa/Accra'}).format(n)
const clock = (n:number)=>`${Math.floor(n/60)%12||12}:${String(n%60).padStart(2,'0')} ${n<720?'am':'pm'}`
const stamp = (day:number,time:number)=>day+time*60000
const phonePattern = '[+0-9() .\\-]{7,20}'.replace('(', '\\(').replace(')', '\\)')
const paths:Record<string,string> = {arrow:'M4 12h15m-6-6 6 6-6 6',back:'M20 12H5m6-6-6 6 6 6',up:'M6 18 18 6M7 6h11v11',pin:'M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',plus:'M12 5v14M5 12h14',close:'m6 6 12 12M18 6 6 18',chat:'M20 11.5a8 8 0 0 1-11.4 7.2L4 20l1.3-4.4A8 8 0 1 1 20 11.5Z',check:'m5 12 4 4L19 6',mark:'M12 12C4 11 2 6 5 5s6 1 7 7Zm0 0c1-8 6-10 7-7s-1 6-7 7Zm0 0c8 1 10 6 7 7s-6-1-7-7Zm0 0c-1 8-6 10-7 7s1-6 7-7Z'}
function Icon({name,size=18}:{name:string;size?:number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
function Photo({i,alt:given}:{i?:number;alt?:string}) {
  const [failed,setFailed]=useState(false)
  const alt=given!==undefined?given:i===undefined?'Blush and chocolate French nail art on crossed hands':`${work[i]} manicure`
  return failed?<div className="fallback" role="img" aria-label={alt}>Image unavailable</div>:<img src={i===undefined?hero:shots[i]} alt={alt} onError={()=>setFailed(true)}/>
}
function Dialog({title,close,children,sheet=false}:{title:string;close:()=>void;children:ReactNode;sheet?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=ref.current;el?.showModal();const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=before}},[])
  return <dialog ref={ref} aria-label={title} className={sheet?'sheet':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.currentTarget===e.target)close()}}><div className="dialog-inner"><header className="dialog-head"><h2>{title}</h2><button className="icon" aria-label="Close dialog" onClick={close}><Icon name="close"/></button></header>{children}</div></dialog>
}
function Summary({rows}:{rows:[string,ReactNode][]}) {
  return <dl className="summary">{rows.map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>
}
function BookingHeader({step,backLabel,onBack}:{step:number;backLabel:string;onBack:()=>void}) {
  return <>
    <header className="booking-header">
      <button className="quiet" onClick={onBack}><Icon name="back" size={17}/>{backLabel}</button>
      <p className="booking-brand">Haizel Luxe Studio</p>
      <span className="booking-city"><Icon name="pin" size={16}/>Accra</span>
    </header>
    <ol className="booking-progress" aria-label="Booking progress">
      {['Service','Time','Review'].map((text,i)=><li key={text} aria-current={step===i?'step':undefined} data-complete={i<step}>
        <span className="step-number" aria-hidden="true">{i<step?<Icon name="check" size={14}/>:i+1}</span>
        <span>{text}{i<step&&<span className="sr-only">, completed</span>}</span>
      </li>)}
    </ol>
  </>
}
const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const monthStart = (value:number, offset=0) => {
  const day = new Date(value)
  return Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+offset,1)
}
function DateCalendar({days,free,selected,onSelect}:{days:number[];free:boolean[];selected:number;onSelect:(i:number)=>void}) {
  const [month,setMonth]=useState(()=>monthStart(days[selected]))
  const previous=monthStart(month,-1)
  const next=monthStart(month,1)
  const offset=(new Date(month).getUTCDay()+6)%7
  const count=(next-month)/86400000
  const monthName=date(month,{month:'long',year:'numeric'})
  return <div className="date-calendar">
    <div className="calendar-header">
      <h2>Choose a date</h2>
      <p className="muted">Appointments open up to 14 days ahead.</p>
    </div>
    <div className="calendar-month">
      <button type="button" className="icon" aria-label="Previous month" aria-disabled={month<=monthStart(days[0])} onClick={()=>{if(month>monthStart(days[0]))setMonth(previous)}}><Icon name="back" size={16}/></button>
      <h3 aria-live="polite">{monthName}</h3>
      <button type="button" className="icon" aria-label="Next month" aria-disabled={next>days[days.length-1]} onClick={()=>{if(next<=days[days.length-1])setMonth(next)}}><Icon name="arrow" size={16}/></button>
    </div>
    <table className="calendar-grid" aria-label={monthName}>
      <thead><tr>{weekdays.map(text=><th scope="col" key={text}><span aria-hidden="true">{text.slice(0,3)}</span><span className="sr-only">{text}</span></th>)}</tr></thead>
      <tbody>{Array.from({length:Math.ceil((offset+count)/7)},(_,week)=><tr key={week}>
        {Array.from({length:7},(_,weekday)=>{
          const number=week*7+weekday-offset+1
          if(number<1||number>count)return <td key={weekday}/>
          const value=month+(number-1)*86400000
          const index=days.indexOf(value)
          return <td key={weekday}>{index<0?<span className="calendar-outside">{number}<span className="sr-only">, outside booking window</span></span>:
            <button type="button" className={`calendar-day ${free[index]?'':'calendar-booked'}`} aria-pressed={index===selected} aria-label={`${date(value)}, ${free[index]?'times available':'fully booked, waitlist available'}`} onClick={()=>onSelect(index)}>
              <span>{number}</span>{free[index]&&<i className="dot" aria-hidden="true"/>}
            </button>}</td>
        })}
      </tr>)}</tbody>
    </table>
    <div className="calendar-legend"><span><i className="dot" aria-hidden="true"/>Available</span><span><i className="booked-key" aria-hidden="true"/>Fully booked</span></div>
  </div>
}
// A booking from the store, in the shape these screens use.
function toEntry(b:Booking):Entry {
  const day=Math.floor(b.start/86400000)*86400000
  return {service:Math.max(0,SERVICE_IDS.indexOf(b.serviceId)),shape:b.sel?.shape??0,extras:b.sel?.extras??[],day,time:Math.round((b.start-day)/60000),name:b.client,phone:b.phone,code:b.code,status:b.status==='pending'?'Pending':b.status==='cancelled'||b.status==='noshow'?'Cancelled':'Confirmed'}
}
// Sample details for each photo, so a client can book the look they see. Replace with the studio's own.
const looks:Selection[] = [{service:1,shape:3,extras:[0]},{service:0,shape:1,extras:[4,2]},{service:2,shape:0,extras:[5]},{service:1,shape:2,extras:[8]},{service:7,shape:3,extras:[8]},{service:6,shape:1,extras:[10]}]
const lookText = (i:number)=>{const l=looks[i];return [`${services[l.service].group}, ${services[l.service].name.toLowerCase()}`,shapes[l.shape],...l.extras.map(x=>extras[x][0])].join(' · ')}
const details = (s:Selection):[string,ReactNode][]=>[['Service',label(s.service)],['Shape',shapes[s.shape]],['Add-ons',s.extras.map(i=>extras[i][0]).join(', ')||'None']]

export default function App({start=''}:{start?:string}) {
  const [today]=useState(()=>Math.floor(Date.now()/86400000)*86400000)
  const days=Array.from({length:14},(_,i)=>today+i*86400000)
  const [page,setPage]=useState<Page>(()=>start.startsWith('t-')?'sent':start==='book'?'studio':window.location.hash==='#gallery'?'gallery':'welcome')
  const [photo,setPhoto]=useState<number|null>(null)
  const [intro0,setIntro0]=useState(()=>page==='welcome') // first load only: the photo settles in, then the words rise
  const [leaving,setLeaving]=useState(false) // Book now: the photo zooms in and fades into the page first
  // The service, time and review pages' contents come in once each, the first time each opens
  // (not again when coming back to it).
  const [seen,setSeen]=useState<Page[]>([])
  const entering=['studio','time','review'].includes(page)&&!seen.includes(page)
  useEffect(()=>{if(entering){const t=setTimeout(()=>setSeen(list=>[...list,page]),1400);return()=>clearTimeout(t)}},[page,entering])
  const [group,setGroup]=useState(groups[0])
  const [customized,setCustomized]=useState(false)
  const [draftLook,setDraftLook]=useState<number|null>(null)
  const bookLook=(i:number)=>{setPhoto(null);setGroup(services[looks[i].service].group);setDraftLook(i);setDraft({...looks[i],extras:[...looks[i].extras]})}
  const [draft,setDraft]=useState<Selection|null>(null)
  const [selection,setSelection]=useState<Selection>({service:0,shape:0,extras:[]})
  const [day,setDay]=useState(0)
  const [time,setTime]=useState<number|null>(null)
  const [name,setName]=useState('')
  const [phone,setPhone]=useState('')
  const [modal,setModal]=useState<'wait'|'cancel'|'chat'|null>(null)
  const [notice,setNotice]=useState('')
  const store=useStore()
  const biz=getBusiness(SLUG,store)!
  const mine=store.bookings.filter(b=>b.biz===SLUG)
  const entries:Entry[]=mine.map(toEntry)
  const [wait,setWait]=useState<Wait[]>([])
  const [code,setCode]=useState(start.startsWith('t-')?start.slice(2):'')
  const [filter,setFilter]=useState('All bookings')
  const heading=useRef<HTMLHeadingElement>(null)
  const sent=entries.find(e=>e.code===code)
  const [galleryFrom,setGalleryFrom]=useState<Page>('welcome') // the gallery's back button returns here
  const go=(next:Page)=>{if(next==='gallery'&&page!=='gallery')setGalleryFrom(page==='time'||page==='review'?page:page==='studio'?'studio':'welcome');if(page==='gallery'&&window.location.hash==='#gallery')window.history.replaceState(null,'',window.location.pathname+window.location.search);setPage(next);setNotice('');window.scrollTo(0,0);requestAnimationFrame(()=>{if(!document.querySelector('dialog[open]'))heading.current?.focus({preventScroll:true})})}
  const available=(d:number,t:number,service=selection.service)=>{
    const start=stamp(days[d],t), end=stamp(days[d],t+services[service].min)
    const hours=biz.hours[new Date(days[d]).getUTCDay()]
    return !!hours&&t>=hours[0]&&t+services[service].min<=hours[1]&&start>Date.now()&&!getState().bookings.some(b=>b.biz===SLUG&&b.status!=='cancelled'&&b.status!=='noshow'&&start<b.end&&end>b.start)
  }
  const free=days.map((_,d)=>periods.some(([,slots])=>slots.some(t=>available(d,t))))
  const chooseOptions=(options:Selection)=>{
    if(!customized||options.service!==selection.service||time===null||!available(day,time,options.service)){
      const nextDay=days.findIndex((_,index)=>periods.some(([,slots])=>slots.some(slot=>available(index,slot,options.service))))
      setDay(Math.max(nextDay,0));setTime(null)
    }
    setSelection(options);setCustomized(true);setDraft(null);go('time')
  }
  const update=(id:string,status:Status)=>{const b=mine.find(e=>e.code===id);if(b)setStatus(b.id,status==='Pending'?'pending':status==='Confirmed'?'confirmed':'cancelled');setModal(null);setNotice(`Booking ${id} ${status.toLowerCase()}.`)}
  const calendar=(entry:Entry)=>{
    const fmt=(value:number)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
    const url=URL.createObjectURL(new Blob([['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Haizel Luxe Studio//Booking//EN','BEGIN:VEVENT',`UID:${entry.code}@haizel-luxe`,`DTSTAMP:${fmt(Date.now())}`,`DTSTART:${fmt(stamp(entry.day,entry.time))}`,`DTEND:${fmt(stamp(entry.day,entry.time+services[entry.service].min))}`,'SUMMARY:Haizel Luxe Studio appointment','LOCATION:Accra',`STATUS:${entry.status==='Confirmed'?'CONFIRMED':'TENTATIVE'}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n')],{type:'text/calendar'}))
    const link=document.createElement('a');link.href=url;link.download=`haizel-${entry.code}.ics`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const back=(text:string,to:Page,step?:string)=><div className="top"><button className="quiet" onClick={()=>go(to)}><Icon name="back"/>{text}</button>{step&&<span className="muted">{step}</span>}</div>
  const intro=(title:ReactNode,sub?:string)=><header className="intro"><h1 tabIndex={-1} ref={heading}>{title}</h1>{sub&&<p>{sub}</p>}</header>
  const fields=<div className="fields"><label>Name<input placeholder="Full name" required value={name} onChange={e=>setName(e.target.value)} autoComplete="name" pattern=".*\S.*"/></label><label>Phone<input placeholder="e.g. 024 000 0000" required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" pattern={phonePattern}/></label></div>
  return <>
    {page==='welcome'?<main className={`welcome${leaving?' leaving':''}${intro0?' arriving':''}`} onAnimationEnd={e=>{if(e.target===e.currentTarget.querySelector('.welcome-book'))setIntro0(false)}}>
      <div className="hero"><Photo/></div>
      <div className="welcome-copy">
      <h1 ref={heading} tabIndex={-1}>Haizel Luxe Studio</h1>
      <p>Luxury nails in Accra</p>
      <button className="welcome-book" disabled={leaving} onClick={()=>{setIntro0(false);setLeaving(true);setTimeout(()=>{go('studio');setLeaving(false)},matchMedia('(prefers-reduced-motion: reduce)').matches?150:700)}}>Book Now</button>
      </div>
    </main>:<main key={page} className={`page ${page==='gallery'||page==='owner'?'wide':''} ${['studio','time','review'].includes(page)?'booking-page':''} ${page==='time'?'with-dock':''} ${entering?`enter enter-${page}`:''}`}>
      {page==='studio'&&<>
        <BookingHeader step={0} backLabel="Home" onBack={()=>go('welcome')}/>
        {intro(<>Choose your <em>service</em></>,'Pick a nail service, then customize the shape and finish.')}
        <section className="looks" aria-labelledby="looks-title">
          <div className="looks-head"><h2 id="looks-title">Book a look</h2><button className="quiet" onClick={()=>go('gallery')}>See all <Icon name="arrow" size={15}/></button></div>
          <ul className="looks-track">{work.map((title,i)=><li key={title}><button className="look-card" aria-label={`Book this look: ${title}, ${money(total(looks[i]))}`} onClick={()=>bookLook(i)}>
            <Photo i={i} alt=""/><span className="look-info"><strong>{title}</strong><span>{money(total(looks[i]))} · {length(services[looks[i].service].min)}</span></span>
          </button></li>)}</ul>
        </section>
        <div className="booking-columns">
          <section className="booking-panel" aria-label="Nail services">
            <div className="panel-heading">
              <h2>Nail services</h2>
              <div className="service-switch" role="group" aria-label="Service category">
                {groups.map(item=><button key={item} type="button" aria-pressed={item===group} onClick={()=>setGroup(item)}>{item}</button>)}
              </div>
            </div>
            <ul className="booking-service-list" aria-label={`${group} services`}>
              {services.map((s,i)=>s.group===group&&<li key={i}>
                <button className="booking-service" onClick={()=>{setDraftLook(null);setDraft(customized&&selection.service===i?selection:{service:i,shape:0,extras:[]})}}>
                  <span><strong className="service-name">{s.name}</strong><span className="service-description">{s.desc}</span></span>
                  <span className="service-facts"><strong>{money(s.price)}</strong><span>{length(s.min)}</span></span>
                  <span className="service-arrow"><Icon name="arrow" size={17}/></span>
                </button>
              </li>)}
            </ul>
          </section>
          <aside className="booking-aside booking-panel" aria-label="Before you book">
            <h2>Before you book</h2>
            <p>Choose an available time and send a request. Haizel will confirm your appointment.</p>
            <div className="booking-deposit"><strong>GH₵50 deposit</strong><p>The deposit secures your appointment and comes off your total.</p></div>
          </aside>
        </div>
        <footer className="booking-footer"><button className="quiet" onClick={()=>{window.location.hash='dashboard'}}>Owner dashboard <Icon name="up" size={14}/></button></footer>
      </>}
      {page==='gallery'&&<>{back(galleryFrom==='welcome'?'Home':galleryFrom==='studio'?'Services':'Back',galleryFrom)}<div className="text-center">{intro(<>Luxe <em>work</em></>,'A closer look at the details.')}</div><div className="gallery-grid">{work.map((title,i)=><figure key={title}><button aria-label={`Enlarge ${title}`} onClick={()=>setPhoto(i)}><Photo i={i}/></button><figcaption><span className="look-caption"><span className="section-row"><span>{title}</span><strong>{money(total(looks[i]))}</strong></span><span className="muted">{lookText(i)}</span></span><button className="quiet look-book" onClick={()=>bookLook(i)}>Book this look <Icon name="arrow" size={15}/></button></figcaption></figure>)}</div><div className="text-center mt-8"><button className="btn outline" onClick={()=>go('studio')}>See all services <Icon name="arrow"/></button></div></>}
      {page==='time'&&<>
        <BookingHeader step={1} backLabel="Services" onBack={()=>go('studio')}/>
        {intro(<>Pick a <em>time</em></>,'Choose a date and time that work for you. All times are local to Accra.')}
        <section className="booking-panel time-panel calendar-panel">
          <DateCalendar days={days} free={free} selected={day} onSelect={i=>{if(day!==i){setDay(i);setTime(null);setNotice('')}}}/>
          <div className="time-results">
            <h3 className="selected-date" aria-live="polite">{date(days[day])}</h3>
            {free[day]?periods.map(([title,slots])=>{const open=slots.filter(t=>available(day,t));return open.length>0&&<section key={title} className="time-period"><h4 className="mb-2 font-semibold">{title}</h4><div className="chips">{open.map(t=><button className="chip" key={t} aria-pressed={time===t} onClick={()=>setTime(t)}>{clock(t)}</button>)}</div></section>}):<div className="pt-3"><p className="muted">No times are available on this day.</p><button className="btn outline mt-3" onClick={()=>setModal('wait')}>Join the waitlist</button></div>}
          </div>
        </section>
        <div className="dock"><div><section><strong>{label(selection.service)}</strong><p className="muted">{money(total(selection))} · {length(services[selection.service].min)}</p></section><button className="btn primary" disabled={time===null||!available(day,time)} onClick={()=>go('review')}>Continue <Icon name="arrow"/></button></div></div>
      </>}
      {page==='review'&&time!==null&&<>
        <BookingHeader step={2} backLabel="Times" onBack={()=>go('time')}/>
        {intro(<>Review and <em>send</em></>,'Check your appointment details before sending your request.')}
        <div className="review-columns">
        <section className="booking-panel appointment-panel">
          <h2>Your appointment</h2>
          <p className="appointment-date">{date(days[day])} · {clock(time)}</p>
          <Summary rows={[...details(selection),['Duration',length(services[selection.service].min)],['Total',money(total(selection))]]}/>
          {selection.extras.includes(11)&&<p className="muted mt-2">Charms are GH₵3–15 each, priced on the day.</p>}
          <p className="booking-deposit">A GH₵50 deposit secures your appointment. It comes off your total.</p>
        </section>
        <form className="form booking-panel appointment-panel" onSubmit={e=>{
          e.preventDefault()
          freshState() // another tab may have just taken this time
          if(!available(day,time)){go('time');setTime(null);setNotice('That time is no longer available. Please choose another.');return}
          const begin=stamp(days[day],time)
          const made=addBooking({biz:SLUG,serviceId:SERVICE_IDS[selection.service],staffId:biz.staff[0].id,start:begin,end:begin+services[selection.service].min*60000,client:name.trim(),phone:phone.trim(),status:biz.autoConfirm?'confirmed':'pending',source:'online',extras:[shapes[selection.shape]+' shape',...selection.extras.map(i=>extras[i][0])].join(', '),total:total(selection),sel:{shape:selection.shape,extras:selection.extras}})
          setCode(made.code);go('sent')
        }}>
          <h2>Your details</h2>{fields}<h2 className="mt-2">Studio policies</h2>
          <div className="policy">{policies.map(([title,text])=><details key={title}><summary>{title}</summary><p>{text}</p></details>)}</div>
          <label className="check"><input required type="checkbox"/>I've read the policies</label>
          <button className="btn primary" type="submit">Send request <Icon name="arrow"/></button><p className="muted text-center">Prototype only. No payment is taken.</p>
        </form>
        </div>
      </>}
      {page==='sent'&&sent&&<>{back('Back to studio','studio')}{intro(sent.status==='Cancelled'?'Booking cancelled':'Request sent',sent.status==='Cancelled'?'Your time has been released.':'Your appointment request is in.')}
        <section className="card ticket"><span className="badge" data-status={sent.status}>{sent.status==='Pending'?'Waiting for Haizel to confirm':sent.status}</span><h2>{date(sent.day)}</h2><p className="text-2xl mb-3">{clock(sent.time)} <span className="muted text-sm">· Accra time</span></p><Summary rows={[[ 'Service', label(sent.service)],['Total',money(total(sent))],['Booking code',<span className="tracking-widest">{sent.code}</span>]]}/></section>
        {sent.status!=='Cancelled'&&<><div className="chips mt-4"><button className="btn outline" onClick={()=>calendar(sent)}>Add to calendar</button><button className="btn outline" onClick={()=>setModal('chat')}><Icon name="chat"/>Message on WhatsApp</button></div><button className="quiet underline mt-2" onClick={()=>setModal('cancel')}>Cancel booking</button></>}
      </>}
      {page==='owner'&&<>{back('Back to studio','studio')}{intro('Owner dashboard','Manage studio requests and the waitlist. Changes are kept in this session only.')}
        {sent&&<button className="quiet mb-3" onClick={()=>go('sent')}>View latest client ticket <Icon name="arrow"/></button>}
        <div className="metrics">{['Pending','Confirmed','Waitlist'].map(value=><button key={value} className="card metric" aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==='Pending'?'Pending requests':value}<strong>{value==='Waitlist'?wait.length:entries.filter(e=>e.status===value).length}</strong></button>)}</div>
        <div className="section-row flex-wrap mt-7"><h2>{filter==='Waitlist'?'Waitlist':'Appointments'}</h2><label className="flex items-center gap-2">Show <select value={filter} onChange={e=>setFilter(e.target.value)}>{['All bookings','Pending','Confirmed','Cancelled','Waitlist'].map(value=><option key={value}>{value}</option>)}</select></label></div>
        {filter==='Waitlist'?(wait.length?wait.map((entry,i)=><article key={i} className="card owner-card"><div><h3>{entry.name}</h3><p>{date(entry.day)} · {label(entry.service)}</p><a className="quiet" href={`tel:${entry.phone}`}>{entry.phone}</a></div><button className="btn outline" onClick={()=>{setWait(current=>current.filter((_,n)=>n!==i));setNotice('Waitlist entry removed.')}}>Remove</button></article>):<p className="card">The waitlist is empty.</p>):(()=>{
          const visible=entries.filter(e=>filter==='All bookings'||e.status===filter).sort((a,b)=>stamp(a.day,a.time)-stamp(b.day,b.time))
          return visible.length?visible.map(entry=><article className="card owner-card" key={entry.code}><div><p className="muted">{date(entry.day)} · {clock(entry.time)}</p><h3>{entry.name}</h3><p>{label(entry.service)} · {money(total(entry))}</p><details><summary>Booking details</summary><Summary rows={[...details(entry),['Phone',entry.phone],['Code',entry.code]]}/></details></div><div className="owner-actions"><span className="badge" data-status={entry.status}>{entry.status}</span><div className="chips">{entry.status==='Pending'&&<button className="btn primary" onClick={()=>update(entry.code,'Confirmed')}>Confirm</button>}{entry.status!=='Cancelled'&&<button className="btn outline" onClick={()=>update(entry.code,'Cancelled')}>Cancel</button>}</div></div></article>):<p className="card">No appointments match this view.</p>
        })()}
      </>}
      {notice&&<p className="notice" role="status">{notice}</p>}
    </main>}
    {draft&&<Dialog title="Customize your set" sheet close={()=>{setDraft(null);setDraftLook(null)}}>
      <div className="dialog-body">{draftLook!==null&&<p className="look-note">{work[draftLook]} look · change anything you like</p>}<p className="option-service">{label(draft.service)} · {length(services[draft.service].min)}</p><h3 className="mt-4 mb-2">Shape</h3><div className="chips" role="group" aria-label="Nail shape">{shapes.map((shape,i)=><button className="chip" aria-pressed={draft.shape===i} key={shape} onClick={()=>setDraft({...draft,shape:i})}>{shape}{i>2?' +GH₵10':''}</button>)}</div>
      <h3 className="mt-5 mb-2">Optional add-ons</h3>{extras.map(([title,amount],i)=><label className="addon" key={title}><span><input type="checkbox" checked={draft.extras.includes(i)} onChange={e=>setDraft({...draft,extras:e.target.checked?[...draft.extras,i]:draft.extras.filter(a=>a!==i)})}/>{title}</span><span className="muted">{amount?`+${money(amount)}`:'GH₵3–15 each'}</span></label>)}</div>
      <footer className="dialog-foot"><div><span className="muted">Running total</span><strong className="block text-xl" aria-live="polite">{money(total(draft))}</strong>{draft.extras.includes(11)&&<span className="muted">Charms priced on the day</span>}</div><button className="btn primary" onClick={()=>chooseOptions(draft)}>Pick a time <Icon name="arrow"/></button></footer>
    </Dialog>}
    {photo!==null&&<Dialog title={work[photo]} close={()=>setPhoto(null)}><div className="dialog-body lightbox"><Photo i={photo} key={photo}/><div className="section-row mt-3"><button className="icon" aria-label="Previous photo" onClick={()=>setPhoto((photo+5)%6)}><Icon name="back"/></button><span>{photo+1} / 6</span><button className="icon" aria-label="Next photo" onClick={()=>setPhoto((photo+1)%6)}><Icon name="arrow"/></button></div><div className="look-detail mt-3"><div><p>{lookText(photo)}</p><p className="muted">{money(total(looks[photo]))} · {length(services[looks[photo].service].min)}</p></div><button className="btn primary" onClick={()=>bookLook(photo)}>Book this look <Icon name="arrow"/></button></div></div></Dialog>}
    {modal==='wait'&&<Dialog title="Join the waitlist" close={()=>setModal(null)}><form className="dialog-body form" onSubmit={e=>{e.preventDefault();const item={day:days[day],service:selection.service,name:name.trim(),phone:phone.trim()};if(wait.some(w=>w.day===item.day&&w.phone===item.phone&&w.service===item.service))setNotice('You’re already on the waitlist for this day.');else{setWait(list=>[...list,item]);setNotice(`You joined the waitlist for ${date(item.day)}.`)}setModal(null)}}>
      <p>{date(days[day])} · {label(selection.service)}</p>{fields}<button className="btn primary">Join waitlist</button></form></Dialog>}
    {modal==='cancel'&&sent&&<Dialog title="Cancel this booking?" close={()=>setModal(null)}><div className="dialog-body"><p>Your appointment time will be released. The studio’s non-refundable deposit policy applies.</p><div className="chips mt-4"><button className="btn outline" onClick={()=>setModal(null)}>Keep booking</button><button className="btn primary" onClick={()=>update(sent.code,'Cancelled')}>Cancel booking</button></div></div></Dialog>}
    {modal==='chat'&&<Dialog title="WhatsApp" close={()=>setModal(null)}><div className="dialog-body"><p>No studio number is connected to this prototype. Open a draft in WhatsApp and choose a recipient there.</p><a className="btn outline mt-4" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(page==='sent'&&sent?`Hi Haizel, I’m checking on appointment ${sent.code}.`:'Hi Haizel, I have a question about booking at Haizel Luxe Studio.')}`}>Open WhatsApp draft <Icon name="up"/></a></div></Dialog>}
  </>
}
