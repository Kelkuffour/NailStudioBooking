import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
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
import { useStore, getState, getBusiness, isTaken, refreshBusy, loadTickets, requestBooking, cancelTicket, joinWait } from '../lib/store'
import { why, unreachable } from '../lib/db'
import { formatPhone, nationalDigits } from '../lib/phone'
import { photos, heroPhoto, workPhotos, film, type PhotoName } from './photos'
import JellyRadio from './components/JellyRadio'
const shots = [shot0, shot1, shot2, shot3, shot4, shot5]
const SLUG = BUSINESSES[0].slug
const SERVICE_IDS = ['hz-ac1','hz-ac2','hz-ac3','hz-ac4','hz-bg1','hz-bg2','hz-bg3','hz-gx1','hz-gx2','hz-gx3','hz-pg1','hz-pg2','hz-pg3','hz-so1','hz-so2','hz-so3','hz-so4','hz-t1','hz-t2','hz-t3','hz-r1','hz-r2']

// Prices from the studio's price list. Durations are estimates: change them here and in src/data.ts.
const groups = ['Acrylic','BIAB','Gel X','Polygel','Stick-on','Toes','Removal']
const services = ([
  ['Acrylic','Short',90,120,'An everyday acrylic set with just a little length.'],['Acrylic','Medium',105,150,'A little more length without getting in the way.'],['Acrylic','Long',120,180,'A longer set with more room for nail art.'],['Acrylic','Extra long',135,200,'An extra-long set that makes a statement.'],
  ['BIAB','Short',75,150,'Builder gel on your natural nails, kept short.'],['BIAB','Medium',90,180,'Builder gel with a little added length.'],['BIAB','Long',105,200,'Builder gel built up to a longer length.'],
  ['Gel X','Short',90,150,'Soft gel tips at an easy everyday length.'],['Gel X','Medium',105,180,'Soft gel tips with a little extra length.'],['Gel X','Long',120,200,'Long soft gel tips with room for art.'],
  ['Polygel','Short',90,130,'A light, strong polygel set, kept short.'],['Polygel','Medium',105,150,'A polygel set with a little extra length.'],['Polygel','Long',120,180,'A long polygel set with room for art.'],
  ['Stick-on','Short',45,100,'A ready-to-wear set at an easy everyday length.'],['Stick-on','Medium',60,120,'A ready-to-wear set with a little extra length.'],['Stick-on','Long',75,150,'A long ready-to-wear set with room for art.'],['Stick-on','Extra long',90,180,'Our longest ready-to-wear set.'],
  ['Toes','Acrylic toes',75,100,'A full acrylic set for your toes.'],['Toes','Stick-on toes',30,80,'A clean stick-on set for your toes.'],['Toes','Gel polish on toes',30,50,'Gel polish on your natural toenails.'],
  ['Removal','Soak off',45,50,'Safe removal of an old acrylic or gel set.'],['Removal','Gel polish removal',20,30,'Removal of old gel polish.'],
] as const).map(([group,name,min,price,desc])=>({group,name,min,price,desc}))
// Toes and removals skip the shape; removals skip add-ons too.
const hasShape = (i:number)=>!['Toes','Removal'].includes(services[i].group)
const hasExtras = (i:number)=>services[i].group!=='Removal'
const shapes = ['Square','Round','Coffin','Almond','Stiletto']
// Add-ons are priced for the full set, per finger, or per 2 fingers ('pair').
const extras = [['French tips + mini designs',50,'set'],['Chrome',25,'set'],['Cat-eye',5,'finger'],['3D flower',20,'pair'],['Lace design',20,'pair'],['Stones',5,'pair'],['Ombré',20,'pair'],['Encapsulation',20,'pair'],['Marble',5,'finger'],['Charms',5,'pair'],['Foils',5,'pair']] as const
const perUnit = (i:number)=>{const [,amount,unit]=extras[i];return unit==='set'?money(amount):`${money(amount)} ${unit==='finger'?'a nail':'for 2 nails'}`}
// Shape photos from Rose, served from img/ (shape-<name>.webp and shape-<name>-tile.webp). Shapes without one show an outline.
const shapePhotos = new Set(['Square','Round','Stiletto'])
const shapeOutline = ['M7 31V9q0-2 2-2h6q2 0 2 2v22','M7 31V12a5 5 0 0 1 10 0v19','M7 31V12l2.5-7h5L17 12v19','M7 31V14Q7 7 12 3q5 4 5 11v17','M7 31V16L12 2l5 14v15']
// Letters for the "How booking works" heading: each starts scattered, tilted and blurred, then settles
// into place one after another (see .asm in index.css). Offsets are fixed per letter so renders match.
const rand = (n:number)=>{const x=Math.sin(n*12.9898)*43758.5453;return x-Math.floor(x)}
const Scatter = ({text,from=0,spread,delay=0}:{text:string;from?:number;spread:number;delay?:number})=>{let i=from
  return <>{text.split(/(\s+)/).map((w,wi)=>/^\s*$/.test(w)?w:<span key={wi} className="asm-w" aria-hidden="true">{[...w].map(ch=>{const n=i++,a=rand(n)*Math.PI*2,d=spread*(.5+rand(n+99));return <span key={n} className="asm-c" style={{'--x':`${Math.round(Math.cos(a)*d)}px`,'--y':`${Math.round(Math.sin(a)*d*.7)}px`,'--r':`${Math.round(rand(n+7)*90-45)}deg`,'--d':`${(delay+(n-from)*.035+rand(n+3)*.12).toFixed(2)}s`} as CSSProperties}>{ch}</span>})}</span>)}</>}
const Outline = ({i,size}:{i:number;size:number})=><svg aria-hidden="true" width={size} height={size*4/3} viewBox="0 0 24 32" fill="none" stroke="currentColor" strokeWidth={size>40?1.1:1.6} strokeLinejoin="round"><path d={shapeOutline[i]}/></svg>
const MAP = 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('Accents and Arts, Bubuashie, Accra')
const TRANSPORT = 'Transportation is charged separately from your nail service. Transport is calculated using the prevailing round-trip Uber fare from our starting location at Bubuashie, Accents and Arts.'
const policies = [['Transport',TRANSPORT]] // the studio's only policy for now
const work = ['Soft French','Pink blooms','Chocolate detail','Lavender chrome','Glazed tips','Cherry gloss']
const periods = [['Morning',[540,585,630,675]],['Afternoon',[720,765,810,855,900,945]],['Evening',[960,990,1020,1050,1080]]] as const
type Selection = {service:number; shape:number; extras:number[]; qty?:Record<number,number>} // qty: fingers for per-finger add-ons
type Status = 'Pending'|'Confirmed'|'Cancelled'
type Entry = Selection & {day:number; time:number; name:string; phone:string; code:string; status:Status}
type Page = 'welcome'|'studio'|'gallery'|'time'|'review'|'sent'
const money = (n:number)=>`GH₵${n}`
// A price set to stand out: a small currency mark and a large figure. Screen readers hear "GH₵150".
const Price = ({n}:{n:number})=><span className="price"><span className="price-cur">GH₵</span>{n}</span>
const length = (n:number)=>n<60?`${n} min`:`${Math.floor(n/60)} hr${n%60?` ${n%60}`:''}`
const label = (i:number)=>['Toes','Removal'].includes(services[i].group)?services[i].name:`${services[i].name} · ${services[i].group}`
const fingers = (s:Selection,i:number)=>s.qty?.[i]??(extras[i][2]==='pair'?2:1)
const cost = (s:Selection,i:number)=>{const [,amount,unit]=extras[i];return unit==='set'?amount:unit==='finger'?amount*fingers(s,i):amount*fingers(s,i)/2}
const extraName = (s:Selection,i:number)=>extras[i][2]==='set'?extras[i][0]:`${extras[i][0]} (${fingers(s,i)} nail${fingers(s,i)>1?'s':''})`
const total = (s:Selection)=>services[s.service].price+(hasShape(s.service)&&s.shape>2?10:0)+s.extras.reduce((n,i)=>n+cost(s,i),0)
const date = (n:number,opts:Intl.DateTimeFormatOptions={weekday:'long',day:'numeric',month:'long'})=>new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'Africa/Accra'}).format(n)
const clock = (n:number)=>`${Math.floor(n/60)%12||12}:${String(n%60).padStart(2,'0')} ${n<720?'am':'pm'}`
const stamp = (day:number,time:number)=>day+time*60000
// Kept on this phone: the codes of bookings made here (so the ticket can be found again) and,
// if the client agrees, their name and number for next time.
const MINE='haizel-my-bookings', ME='haizel-client'
const readJSON=<T,>(key:string,fallback:T):T=>{try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback}catch{return fallback}}
const writeJSON=(key:string,v:unknown)=>{try{localStorage.setItem(key,JSON.stringify(v))}catch{}}
// Ghana numbers: 0XX XXX XXXX, 233… or +233…; stored as 233XXXXXXXXX like the rest of the app.
const phoneOk=(p:string)=>/^[235]\d{8}$/.test(nationalDigits(p))
const toIntl=(p:string)=>`233${nationalDigits(p)}`
const typePhone=(raw:string)=>{const d=raw.replace(/\D/g,'');if(d.length<=1)return raw;if((raw.trim().startsWith('+')||d.startsWith('233'))&&d.length<12)return raw;return formatPhone(raw)}
type Field='name'|'phone'|'policy'
const fieldMsg=(k:Field,v:string)=>k==='name'?(v.trim()?'':'Enter your name so Rose knows who is coming.'):k==='phone'?(!v.trim()?'Enter your phone number. Rose confirms on WhatsApp.':phoneOk(v)?'':'Enter a Ghana number, like 024 555 1234 or +233 24 555 1234.'):''
// Each page has its own address, so the phone's Back button steps back through the booking.
const hashOf=(p:Page,code='')=>p==='welcome'?'':p==='studio'?'#book':p==='sent'?`#t-${code}`:`#${p}`
const pageOf=(h:string):Page=>h.startsWith('t-')?'sent':h==='book'?'studio':/* h==='gallery'?'gallery': (gallery hidden for now) */h==='time'?'time':h==='review'?'review':'welcome'
const paths:Record<string,string> = {chev:'m9 6 6 6-6 6',arrow:'M4 12h15m-6-6 6 6-6 6',back:'M20 12H5m6-6-6 6 6 6',up:'M6 18 18 6M7 6h11v11',pin:'M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',plus:'M12 5v14M5 12h14',close:'m6 6 12 12M18 6 6 18',chat:'M20 11.5a8 8 0 0 1-11.4 7.2L4 20l1.3-4.4A8 8 0 1 1 20 11.5Z',check:'m5 12 4 4L19 6',mark:'M12 12C4 11 2 6 5 5s6 1 7 7Zm0 0c1-8 6-10 7-7s-1 6-7 7Zm0 0c8 1 10 6 7 7s-6-1-7-7Zm0 0c-1 8-6 10-7 7s1-6 7-7Z'}
// WhatsApp's own mark, in its own green where it sits on a light button
const WaGlyph = ({size=18}:{size?:number})=><svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
const CalGlyph = ()=><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>
function Icon({name,size=18}:{name:string;size?:number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}
function Photo({i,alt:given}:{i?:number;alt?:string}) {
  const [failed,setFailed]=useState(false)
  const alt=given!==undefined?given:i===undefined?'Blush and chocolate French nail art on crossed hands':`${work[i]} manicure`
  return failed?<div className="fallback" role="img" aria-label={alt}>Image unavailable</div>:<img src={i===undefined?hero:shots[i]} alt={alt} onError={()=>setFailed(true)}/>
}
// The studio's photographs, served as separate files from img/ (see src/client/photos.ts).
// art: the full portrait on phones, the 3:2 crop around the nails from 700px up.
const IMG='img/'
function StudioPhoto({name,wide=false,art=false,sizes,priority=false}:{name:PhotoName;wide?:boolean;art?:boolean;sizes:string;priority?:boolean}) {
  const [failed,setFailed]=useState(false)
  const alt=photos[name].alt
  if(failed)return <div className="fallback" role="img" aria-label={alt}/>
  const set=(crop:boolean,type:string)=>(crop?[640,960,1242]:[480,720,1080,1242]).map(w=>`${IMG}${name}${crop?'-wide':''}-${w}.${type} ${w}w`).join(', ')
  return <picture>
    {art&&<><source media="(min-width: 700px)" type="image/avif" srcSet={set(true,'avif')} sizes={sizes}/><source media="(min-width: 700px)" type="image/webp" srcSet={set(true,'webp')} sizes={sizes}/></>}
    <source type="image/avif" srcSet={set(wide,'avif')} sizes={sizes}/>
    <source type="image/webp" srcSet={set(wide,'webp')} sizes={sizes}/>
    <img src={`${IMG}${name}${wide?'-wide-960':'-720'}.webp`} alt={alt} width={1242} height={wide?828:2208} style={art?undefined:{objectPosition:photos[name].focus}}
      loading={priority?'eager':'lazy'} decoding="async" {...(priority?{fetchPriority:'high' as const}:{})} onError={()=>setFailed(true)}/>
  </picture>
}
// The short film: a still until someone presses Play, so the video never loads on its own.
function Film() {
  const ref=useRef<HTMLVideoElement>(null)
  const [started,setStarted]=useState(false)
  const [playing,setPlaying]=useState(false)
  const toggle=()=>{if(!started){setStarted(true);setPlaying(true);return}const v=ref.current;if(!v)return;if(v.paused){v.play();setPlaying(true)}else{v.pause();setPlaying(false)}}
  return <div className="film">
    {started?<video ref={ref} src={IMG+film.src} autoPlay muted loop playsInline width={480} height={854} aria-label={film.label}/>
      :<picture><source type="image/avif" srcSet={`${IMG}${film.poster}.avif`}/><img src={`${IMG}${film.poster}.webp`} alt="" width={480} height={854} loading="lazy" decoding="async"/></picture>}
    <button className="film-play" aria-label={playing?'Pause the film':'Play the film'} onClick={toggle}><span aria-hidden="true">{playing?'Pause':'Play'}</span></button>
  </div>
}
function Dialog({title,sub,close,children,sheet=false}:{title:string;sub?:ReactNode;close:()=>void;children:ReactNode;sheet?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=ref.current;el?.showModal();const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=before}},[])
  return <dialog ref={ref} aria-label={title} className={sheet?'sheet':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.currentTarget===e.target)close()}}><div className="dialog-inner"><header className="dialog-head">{sub?<div><h2>{title}</h2><p className="dialog-sub">{sub}</p></div>:<h2>{title}</h2>}<button className="icon" aria-label="Close dialog" onClick={close}><Icon name="close"/></button></header>{children}</div></dialog>
}
// Welcome menu: a full-screen panel opened by the two-line button on the photo.
function SiteNav({close,links}:{close:()=>void;links:[string,()=>void][]}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const el=ref.current;el?.showModal();const before=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=before}},[])
  const main=links.slice(0,-1),[ownerLabel,ownerAct]=links[links.length-1]
  return <dialog ref={ref} aria-label="Menu" className="site-nav" onCancel={e=>{e.preventDefault();close()}}>
    <div className="site-nav-top"><span className="welcome-mark" aria-hidden="true">N<i>·</i>V</span><button className="site-nav-close" aria-label="Close menu" onClick={close}><Icon name="close" size={22}/></button></div>
    <nav aria-label="Site"><ul>{main.map(([label,act])=><li key={label}><button onClick={act}>{label}</button></li>)}</ul></nav>
    <button className="site-nav-owner" onClick={ownerAct}>{ownerLabel} <Icon name="up" size={14}/></button>
  </dialog>
}
function Summary({rows}:{rows:[string,ReactNode][]}) {
  return <dl className="summary">{rows.map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>
}
function BookingHeader({step,backLabel,onBack}:{step:number;backLabel:string;onBack:()=>void}) {
  return <>
    <header className="booking-header">
      <button className="quiet" onClick={onBack}><Icon name="back" size={17}/>{backLabel}</button>
      <p className="booking-brand">Nails Voyage</p>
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
// The bookable window as one row of days: only days that can be picked, each with how many times are free.
function DateStrip({days,counts,selected,onSelect}:{days:number[];counts:number[];selected:number;onSelect:(i:number)=>void}) {
  const row=useRef<HTMLDivElement>(null)
  useEffect(()=>{const r=row.current,b=r?.children[selected] as HTMLElement|undefined;if(r&&b&&r.scrollWidth>r.clientWidth)r.scrollLeft=b.offsetLeft-r.offsetLeft-(r.clientWidth-b.offsetWidth)/2},[])
  const first=date(days[0],{month:'long'}),last=date(days[days.length-1],{month:'long'})
  return <div className="date-strip">
    <div className="strip-head"><h2>{first===last?first:`${first} – ${last}`}</h2><p>Bookable up to 14 days ahead</p></div>
    <div className="strip-days" ref={row} role="group" aria-label="Dates">{days.map((value,i)=>
      <button type="button" key={value} className={`calendar-day ${counts[i]?'':'calendar-booked'}`} aria-pressed={i===selected} aria-label={`${date(value)}, ${counts[i]?`${counts[i]} ${counts[i]===1?'time':'times'} free`:'fully booked, waitlist available'}`} onClick={()=>onSelect(i)}>
        <small>{date(value,{weekday:'short'})}</small><b>{new Date(value).getUTCDate()}</b><em>{counts[i]?`${counts[i]} ${counts[i]===1?'time':'times'}`:'Full'}</em>
      </button>)}</div>
  </div>
}
// A booking from the store, in the shape these screens use.
function toEntry(b:Booking):Entry {
  const day=Math.floor(b.start/86400000)*86400000
  return {service:Math.max(0,SERVICE_IDS.indexOf(b.serviceId)),shape:b.sel?.shape??0,extras:b.sel?.extras??[],qty:b.sel?.qty,day,time:Math.round((b.start-day)/60000),name:b.client,phone:b.phone,code:b.code,status:b.status==='pending'?'Pending':b.status==='cancelled'||b.status==='noshow'?'Cancelled':'Confirmed'}
}
// Sample details for each photo, so a client can book the look they see. Replace with the studio's own.
const looks:Selection[] = [{service:1,shape:3,extras:[0]},{service:0,shape:1,extras:[3]},{service:2,shape:0,extras:[0]},{service:1,shape:2,extras:[1]},{service:14,shape:3,extras:[1]},{service:13,shape:1,extras:[]}]
const lookText = (i:number)=>{const l=looks[i];return [`${services[l.service].group}, ${services[l.service].name.toLowerCase()}`,shapes[l.shape],...l.extras.map(x=>extraName(l,x))].join(' · ')}
const details = (s:Selection):[string,ReactNode][]=>[['Service',label(s.service)],...(hasShape(s.service)?[['Shape',shapes[s.shape]] as [string,ReactNode]]:[]),...(hasExtras(s.service)?[['Add-ons',s.extras.map(i=>extraName(s,i)).join(', ')||'None'] as [string,ReactNode]]:[])]

export default function App({start=''}:{start?:string}) {
  const [today]=useState(()=>Math.floor(Date.now()/86400000)*86400000)
  const days=Array.from({length:14},(_,i)=>today+i*86400000)
  const [page,setPage]=useState<Page>(()=>{const p=pageOf(start);return p==='time'||p==='review'?'studio':p})
  const [photo,setPhoto]=useState<number|null>(null)
  const [nav,setNav]=useState(false)
  const [intro0,setIntro0]=useState(()=>page==='welcome') // first load only: the photo settles in, then the words rise
  // The service, time and review pages' contents come in once each, the first time each opens
  // (not again when coming back to it).
  const [seen,setSeen]=useState<Page[]>([])
  const entering=['time','review'].includes(page)&&!seen.includes(page)
  useEffect(()=>{if(entering){const t=setTimeout(()=>setSeen(list=>[...list,page]),1400);return()=>clearTimeout(t)}},[page,entering])
  const [group,setGroup]=useState(groups[0])
  const [customized,setCustomized]=useState(false)
  const [draftLook,setDraftLook]=useState<number|null>(null)
  const bookLook=(i:number)=>{setPhoto(null);setGroup(services[looks[i].service].group);setDraftLook(i);setDraft({...looks[i],extras:[...looks[i].extras],qty:{...looks[i].qty}})}
  const [draft,setDraft]=useState<Selection|null>(null)
  const [shapeOpen,setShapeOpen]=useState(false) // the shape photo shows as a pop-up only after a shape is tapped
  useEffect(()=>{if(!draft)setShapeOpen(false)},[draft])
  useEffect(()=>{if(!shapeOpen)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setShapeOpen(false)}};document.addEventListener('keydown',k,true);return()=>document.removeEventListener('keydown',k,true)},[shapeOpen])
  const [selection,setSelection]=useState<Selection>({service:0,shape:0,extras:[]})
  const [day,setDay]=useState(0)
  const [time,setTime]=useState<number|null>(null)
  const saved=useState(()=>readJSON<{name?:string;phone?:string}>(ME,{}))[0]
  const [name,setName]=useState(saved.name??'')
  const [phone,setPhone]=useState(saved.phone??'')
  const [remember,setRemember]=useState(true)
  const [agreed,setAgreed]=useState(false)
  const [errors,setErrors]=useState<Partial<Record<Field,string>>>({})
  const [myCodes,setMyCodes]=useState<string[]>(()=>readJSON<string[]>(MINE,[]))
  const [sending,setSending]=useState(false)
  // With the real database, this phone's tickets are fetched by their codes.
  useEffect(()=>{loadTickets([...new Set([...myCodes,...(start.startsWith('t-')?[start.slice(2)]:[])])]).catch(()=>{})},[])
  const [modal,setModal]=useState<'wait'|'cancel'|'policies'|null>(null)
  const [notice,setNotice]=useState('')
  const [fallback,setFallback]=useState('') // a WhatsApp message with the booking, when the request couldn't be sent
  const store=useStore()
  const biz=getBusiness(SLUG,store)!
  const mine=store.bookings.filter(b=>b.biz===SLUG)
  const entries:Entry[]=mine.map(toEntry)
  const [code,setCode]=useState(start.startsWith('t-')?start.slice(2):'')
  const heading=useRef<HTMLHeadingElement>(null)
  const menuHeading=useRef<HTMLHeadingElement>(null)
  // Category tabs: arrows at either end show there is more to swipe to, and step the row along.
  const tabs=useRef<HTMLDivElement>(null)
  const [edge,setEdge]=useState({left:false,right:false})
  const edges=()=>{const el=tabs.current;if(!el)return;const left=el.scrollLeft>4,right=el.scrollLeft+el.clientWidth<el.scrollWidth-4;setEdge(e=>e.left===left&&e.right===right?e:{left,right})}
  useEffect(()=>{edges();window.addEventListener('resize',edges);return()=>window.removeEventListener('resize',edges)},[page])
  const stepTabs=(dir:number)=>{const el=tabs.current;if(el)el.scrollBy({left:dir*el.clientWidth*.7,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
  const sent=entries.find(e=>e.code===code)
  const [galleryFrom,setGalleryFrom]=useState<Page>('welcome') // the gallery's back button returns here
  const go=(next:Page,opts:{replace?:boolean;code?:string}={})=>{
    if(next==='gallery'&&page!=='gallery')setGalleryFrom(page==='time'||page==='review'?page:page==='studio'?'studio':'welcome')
    const url=hashOf(next,opts.code??code)||window.location.pathname+window.location.search
    if(next!==page||opts.replace)window.history[opts.replace?'replaceState':'pushState'](null,'',url)
    setPage(next);setNotice('')
    // Welcome and services are one page: "services" scrolls to its menu, smoothly when already on the page.
    if(next==='studio'){const smooth=(page==='welcome'||page==='studio')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;requestAnimationFrame(()=>toMenu(smooth));return}
    window.scrollTo(0,0);requestAnimationFrame(()=>{if(!document.querySelector('dialog[open]'))heading.current?.focus({preventScroll:true})})
  }
  const toSection=(id:string)=>{const el=document.getElementById(id);if(!el)return;el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});const h=el.querySelector('h2');if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}
  const toMenu=(smooth=false)=>{menuHeading.current?.scrollIntoView({behavior:smooth?'smooth':'auto'});menuHeading.current?.focus({preventScroll:true})}
  useEffect(()=>{if(page==='studio')requestAnimationFrame(()=>toMenu())},[]) // opened at #book
  // Scroll depth on the one page: the welcome photo moves at about half the scroll speed while the name
  // drifts up and fades.
  const onHome=page==='welcome'||page==='studio'
  useEffect(()=>{
    if(!onHome||matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const pic=document.querySelector<HTMLElement>('.welcome-hero .hero picture')
    const copy=document.querySelector<HTMLElement>('.welcome-copy')
    const hero=document.querySelector<HTMLElement>('.welcome-hero')
    let queued=false
    const update=()=>{
      queued=false
      const vh=window.innerHeight
      if(hero&&pic&&copy){
        const top=hero.getBoundingClientRect().top,h=hero.offsetHeight
        if(-top<h){
          const y=Math.max(-top,0)
          pic.style.transform=`translate3d(0,${(y*.45).toFixed(1)}px,0)`
          const t=Math.min(y/(h*.8),1)
          copy.style.opacity=(1-t).toFixed(3);copy.style.transform=`translate3d(0,${(-t*60).toFixed(1)}px,0)`
        }
      }
    }
    const on=()=>{if(!queued){queued=true;requestAnimationFrame(update)}}
    window.addEventListener('scroll',on,{passive:true});window.addEventListener('resize',on);update()
    return()=>{window.removeEventListener('scroll',on);window.removeEventListener('resize',on);for(const el of [pic,copy])if(el){el.style.transform='';el.style.opacity=''}}
  },[onHome])
  // Recent sets: each photo uncovers from the bottom, one after another, the first time the row comes into view.
  useEffect(()=>{
    const rail=document.querySelector<HTMLElement>('.work-rail')
    if(!onHome||!rail||matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return
    if(rail.getBoundingClientRect().top<window.innerHeight*.85)return // already in view: no reveal
    rail.classList.add('reveal')
    const io=new IntersectionObserver(([e])=>{if(e.isIntersecting){rail.classList.add('in');io.disconnect()}},{rootMargin:'0px 0px -15% 0px'})
    io.observe(rail)
    return()=>{io.disconnect();rail.classList.remove('reveal','in')}
  },[onHome])
  // How booking works: the heading's letters assemble, then the steps slide up, the first time it comes into view.
  useEffect(()=>{
    const how=document.getElementById('how')
    if(!onHome||!how||matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return
    if(how.getBoundingClientRect().top<window.innerHeight*.8)return // already in view: show as is
    how.classList.add('asm')
    const h=how.querySelector('h2')!
    const io=new IntersectionObserver(([e])=>{if(e.isIntersecting){how.classList.add('in');io.disconnect()}},{rootMargin:'0px 0px -20% 0px'})
    io.observe(h)
    return()=>{io.disconnect();how.classList.remove('asm','in')}
  },[onHome])
  // Back and Forward (and a typed address): show the page the address names. Time and review need a
  // service chosen first; without one they fall back a step.
  useEffect(()=>{
    const on=()=>{
      const h=window.location.hash.slice(1)
      let next=pageOf(h)
      if(next==='review'&&(time===null||!customized))next='time'
      if(next==='time'&&!customized)next='studio'
      if(next==='sent')setCode(h.slice(2))
      if(next!=='welcome'&&hashOf(next,h.slice(2))!==window.location.hash)window.history.replaceState(null,'',hashOf(next,h.slice(2)))
      setDraft(null);setPhoto(null);setModal(null);setNotice('');setPage(next);if(next==='studio')requestAnimationFrame(()=>toMenu());else window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',on);return()=>window.removeEventListener('hashchange',on)
  },[time,customized])
  useEffect(()=>{if(window.location.hash==='#time'||window.location.hash==='#review')window.history.replaceState(null,'','#book')},[])
  const check=(policy?:boolean)=>{
    const e:Partial<Record<Field,string>>={}
    for(const k of ['name','phone'] as const){const m=fieldMsg(k,k==='name'?name:phone);if(m)e[k]=m}
    if(policy===false)e.policy='Please tick to confirm you’ve read the policies.'
    setErrors(e)
    const first=(['name','phone','policy'] as const).find(k=>e[k])
    if(first)document.getElementById(`f-${first}`)?.focus()
    return !first
  }
  const keepDetails=()=>{if(remember)writeJSON(ME,{name:name.trim(),phone});else try{localStorage.removeItem(ME)}catch{}}
  const upcoming=entries.filter(e=>myCodes.includes(e.code)&&e.status!=='Cancelled'&&stamp(e.day,e.time)>Date.now()).sort((a,b)=>stamp(a.day,a.time)-stamp(b.day,b.time))[0]
  const openTicket=(c:string)=>{setCode(c);go('sent',{code:c})}
  const when=(e:Entry)=>`${date(e.day,{weekday:'short',day:'numeric',month:'short'})} at ${clock(e.time)}`
  const available=(d:number,t:number,service=selection.service)=>{
    const start=stamp(days[d],t), end=stamp(days[d],t+services[service].min)
    const hours=biz.hours[new Date(days[d]).getUTCDay()]
    return !!hours&&t>=hours[0]&&t+services[service].min<=hours[1]&&start>Date.now()&&!isTaken(start,end)
  }
  const counts=days.map((_,d)=>periods.reduce((n,[,slots])=>n+slots.filter(t=>available(d,t)).length,0))
  const free=counts.map(n=>n>0)
  const chooseOptions=(options:Selection)=>{
    if(!customized||options.service!==selection.service||time===null||!available(day,time,options.service)){
      const nextDay=days.findIndex((_,index)=>periods.some(([,slots])=>slots.some(slot=>available(index,slot,options.service))))
      setDay(Math.max(nextDay,0));setTime(null)
    }
    setSelection(options);setCustomized(true);setDraft(null);go('time')
  }
  const calendar=(entry:Entry)=>{
    const fmt=(value:number)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
    const start=stamp(entry.day,entry.time), end=stamp(entry.day,entry.time+services[entry.service].min)
    const title='Nails with Rose · Nails Voyage'
    const notes=`${label(entry.service)}. Booking code ${entry.code}. Transport is charged separately.`
    const ua=navigator.userAgent
    if(/Android/i.test(ua)){
      window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent(notes)}`,'_blank','noopener')
      return
    }
    const esc=(t:string)=>t.replace(/\\/g,'\\\\').replace(/[,;]/g,m=>'\\'+m)
    const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nails Voyage//Booking//EN','BEGIN:VEVENT',`UID:${entry.code}@nailsvoyage`,`DTSTAMP:${fmt(Date.now())}`,`DTSTART:${fmt(start)}`,`DTEND:${fmt(end)}`,`SUMMARY:${esc(title)}`,`DESCRIPTION:${esc(notes)}`,`STATUS:${entry.status==='Confirmed'?'CONFIRMED':'TENTATIVE'}`,'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT2H','DESCRIPTION:Nails with Rose in 2 hours','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
    if(/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)){window.location.href='data:text/calendar;charset=utf8,'+encodeURIComponent(ics);return}
    const url=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}))
    const link=document.createElement('a');link.href=url;link.download=`nails-voyage-${entry.code}.ics`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const back=(text:string,to:Page,step?:string)=><div className="top"><button className="quiet" onClick={()=>go(to)}><Icon name="back"/>{text}</button>{step&&<span className="muted">{step}</span>}</div>
  const intro=(title:ReactNode,sub?:string)=><header className="intro"><h1 tabIndex={-1} ref={heading}>{title}</h1>{sub&&<p>{sub}</p>}</header>
  const field=(k:'name'|'phone',input:ReactNode)=><>{input}{errors[k]&&<span id={`e-${k}`} className="field-error">{errors[k]}</span>}</>
  const fieldsOnly=<div className="fields">
    <label>Name{field('name',<input id="f-name" placeholder="Full name" value={name} onChange={e=>{setName(e.target.value);if(errors.name)setErrors(x=>({...x,name:fieldMsg('name',e.target.value)}))}} onBlur={e=>{if(e.target.value||errors.name)setErrors(x=>({...x,name:fieldMsg('name',e.target.value)}))}} autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name?'e-name':undefined}/>)}</label>
    <label>Phone{field('phone',<input id="f-phone" placeholder="e.g. 024 555 1234" type="tel" inputMode="tel" value={phone} onChange={e=>{const v=typePhone(e.target.value);setPhone(v);if(errors.phone)setErrors(x=>({...x,phone:fieldMsg('phone',v)}))}} onBlur={e=>{if(e.target.value||errors.phone)setErrors(x=>({...x,phone:fieldMsg('phone',e.target.value)}))}} autoComplete="tel" aria-invalid={!!errors.phone} aria-describedby={errors.phone?'e-phone':undefined}/>)}</label>
  </div>
  const rememberBox=<label className="check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Remember my details on this phone</label>
  const fields=<>{fieldsOnly}{rememberBox}</>
  return <>
    {page==='welcome'||page==='studio'?<main key="home" className={`welcome${intro0?' arriving':''}`} onAnimationEnd={e=>{if(e.target===e.currentTarget.querySelector('.welcome-discover'))setIntro0(false)}}>
      <section className="welcome-hero">
        <div className="hero"><StudioPhoto name={heroPhoto} art priority sizes="100vw"/></div>
        <div className="welcome-top"><span className="welcome-mark" aria-hidden="true">N<i>·</i>V</span><button className="welcome-menu" aria-label="Open menu" aria-haspopup="dialog" aria-expanded={nav} onClick={()=>{setIntro0(false);setNav(true)}}><span/><span/></button></div>
        <div className="welcome-copy">
        <p className="welcome-eyebrow">Mobile nail service</p>
        <h1 ref={heading} tabIndex={-1}>Nails Voyage</h1>
        <button className="welcome-book" onClick={()=>{setIntro0(false);go('studio')}}>Book now <Icon name="arrow"/></button>
        {upcoming&&<button className="welcome-ticket" onClick={()=>{setIntro0(false);openTicket(upcoming.code)}}>Your booking: {when(upcoming)} · <u>View ticket</u></button>}
        </div>
        <button className="welcome-discover" onClick={()=>{setIntro0(false);toSection('work')}}>Discover<span aria-hidden="true"/></button>
      </section>
      <section id="work" className="home-work" aria-labelledby="work-h">
        <header className="work-copy"><h2 id="work-h">In the <em>details</em></h2><p>Recent sets from the studio.</p></header>
        <ul className="work-rail">{workPhotos.map((w,i)=><li key={w.name} className={`work-${'abcd'[i]}`}><figure><StudioPhoto name={w.name} sizes="(min-width: 900px) 380px, 34vw"/></figure></li>)}</ul>
      </section>
      {/* Film section: removed for now at the client's request. The film and its poster are still in public/img; to bring it back, remove this comment.
      <section className="home-film" aria-labelledby="film-h">
        <Film/>
        <div className="film-copy">
          <h2 id="film-h">Short, square <em>and soft</em></h2>
          <p>Not every set needs length. A short square French in blush pink, finished with a single flower.</p>
          <button className="quiet on-dark" onClick={()=>{setGroup('Acrylic');go('studio')}}>Book a short set <Icon name="arrow" size={16}/></button>
        </div>
      </section> */}
      <section className="home-menu" id="menu" aria-labelledby="menu-h">
        <div className="menu-copy">
          <h2 id="menu-h" ref={menuHeading} tabIndex={-1}>The <em>menu</em></h2>
          <p className="menu-lede">Choose a service, then its shape, add-ons and a time.</p>
          {upcoming&&<p className="my-booking"><span>You have a booking on {when(upcoming)}.</span><button className="quiet" onClick={()=>openTicket(upcoming.code)}>View ticket <Icon name="arrow" size={15}/></button></p>}
          <div className="tab-row" data-left={edge.left||undefined} data-right={edge.right||undefined}>
          <div ref={tabs} onScroll={edges} className="service-switch">
                <JellyRadio items={groups} value={group} ariaLabel="Service category" size="md" gap={8} radius={18} swell={0.14} barge={4} shrink={0.04}
                  chipColor="#ebe2f7" activeColor="#d6336f" textColor="#4b2a6e" activeTextColor="#ffffff"
                  onChange={(item,i)=>{setGroup(item);tabs.current?.querySelectorAll<HTMLElement>('.jelly-radio__chip')[i]?.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}/>
              </div>
          </div>
          {(edge.left||edge.right)&&<div className="tab-nav">
            <button type="button" className="tab-more" aria-label="Previous categories" disabled={!edge.left} onClick={()=>stepTabs(-1)}><Icon name="back" size={18}/></button>
            <button type="button" className="tab-more" aria-label="More categories" disabled={!edge.right} onClick={()=>stepTabs(1)}><Icon name="arrow" size={18}/></button>
          </div>}
          <ul className="booking-service-list" aria-label={`${group} services`}>
              {services.map((s,i)=>s.group===group&&<li key={i}>
                <button className="booking-service" onClick={()=>{setDraftLook(null);if(!hasExtras(i)){chooseOptions({service:i,shape:0,extras:[]});return}setDraft(customized&&selection.service===i?selection:{service:i,shape:0,extras:[]})}}>
                  <span><strong className="service-name">{s.name}</strong><span className="service-description">{s.desc}</span></span>
                  <span className="service-facts"><Price n={s.price}/></span>
                  <span className="service-arrow"><Icon name="chev" size={18}/></span>
                </button>
              </li>)}
            </ul>
        </div>
      </section>
      <section id="how" className="home-how" aria-labelledby="how-h">
        <div className="how-head"><h2 id="how-h" aria-label="How booking works"><Scatter text="How booking " spread={140}/><em><Scatter text="works" from={10} spread={140}/></em></h2><p className="how-lede" aria-label="Three steps, and you never leave home."><Scatter text="Three steps, and you never leave home." from={100} spread={60} delay={.85}/></p></div>
        <ol className="how-steps">
          <li><span className="how-n" aria-hidden="true">1</span><div><strong>Pick a set and a time</strong><span>Choose from the menu above, then a free slot. Nothing to pay yet.</span></div></li>
          <li><span className="how-n" aria-hidden="true">2</span><div><strong>Rose confirms on WhatsApp</strong><span>She checks your request and messages you to confirm.</span></div></li>
          <li><span className="how-n" aria-hidden="true">3</span><div><strong>She comes to you</strong><span>Rose comes to your place in Accra.</span></div></li>
        </ol>
        <div className="how-end">
          <p className="how-note"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 17h14M6 17v2M18 17v2M4 13l2-5a2 2 0 0 1 1.9-1.4h8.2A2 2 0 0 1 18 8l2 5v4H4z"/></svg><span>Transport is added at the round-trip Uber fare from <a className="how-map" href={MAP} target="_blank" rel="noreferrer">Bubuashie, Accents and Arts</a>.</span></p>
          <div className="how-actions">
            <button className="btn primary" onClick={()=>go('studio')}>Book an appointment <Icon name="arrow"/></button>
            {biz.phone&&<a className="btn how-ask" href={`https://wa.me/${biz.phone.replace(/\D/g,'')}?text=${encodeURIComponent('Hi Rose, I have a question about booking.')}`} target="_blank" rel="noreferrer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg> Ask Rose a question</a>}
          </div>
        </div>
      </section>
      <footer className="home-foot">
        <div className="foot-top">
          <div className="foot-brand">
            <p className="home-foot-name">Nails Voyage</p>
            <p className="foot-tag">Mobile nail artistry across Accra.</p>
          </div>
          <nav className="foot-cols" aria-label="Footer">
            <section><h3>Explore</h3><ul>
              <li><button className="foot-link" onClick={()=>go('studio')}>Services and prices</button></li>
              <li><button className="foot-link" onClick={()=>toSection('work')}>Recent sets</button></li>
            </ul></section>
            <section><h3>Contact</h3><ul>
              {biz.phone&&<li><a className="foot-link foot-wa" href={`https://wa.me/${biz.phone.replace(/\D/g,'')}`} target="_blank" rel="noreferrer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5 5 0 0 0 1.1 2.7 11.5 11.5 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg> WhatsApp Rose</a></li>}
              <li className="foot-plain">Based in Bubuashie, Accra</li>
              <li><a className="foot-link foot-map" href={MAP} target="_blank" rel="noreferrer"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg> See on map</a></li>
            </ul></section>
          </nav>
        </div>
        <div className="foot-bottom">
          <p>© {new Date().getFullYear()} Nails Voyage</p>
          <button className="foot-link foot-owner" onClick={()=>{window.location.href='admin/'}}>Owner sign-in</button>
        </div>
      </footer>
    </main>:<main key={page} className={`page ${page==='gallery'?'wide':''} ${['time','review'].includes(page)?'booking-page':''} ${page==='time'?'with-dock':''} ${entering?`enter enter-${page}`:''}`}>
      {/* Gallery page: hidden for now at the client's request, with Book a look above.
      {page==='gallery'&&<>{back(galleryFrom==='welcome'?'Home':galleryFrom==='studio'?'Services':'Back',galleryFrom)}<div className="text-center">{intro(<>Luxe <em>work</em></>,'A closer look at the details.')}</div><div className="gallery-grid">{work.map((title,i)=><figure key={title}><button aria-label={`Enlarge ${title}`} onClick={()=>setPhoto(i)}><Photo i={i}/></button><figcaption><span className="look-caption"><span className="section-row"><span>{title}</span><strong>{money(total(looks[i]))}</strong></span><span className="muted">{lookText(i)}</span></span><button className="quiet look-book" onClick={()=>bookLook(i)}>Book this look <Icon name="arrow" size={15}/></button></figcaption></figure>)}</div><div className="text-center mt-8"><button className="btn outline" onClick={()=>go('studio')}>See all services <Icon name="arrow"/></button></div></>} */}
      {page==='time'&&<>
        <BookingHeader step={1} backLabel="Services" onBack={()=>go('studio')}/>
        {intro(<>Pick a <em>time</em></>)}
        <section className="time-panel calendar-panel">
          <DateStrip days={days} counts={counts} selected={day} onSelect={i=>{if(day!==i){setDay(i);setTime(null);setNotice('')}}}/>
          <div className="time-results">
            <h3 className="selected-date" aria-live="polite">{date(days[day])}</h3>
            {free[day]?periods.map(([title,slots])=>{const open=slots.filter(t=>available(day,t));return open.length>0&&<section key={title} className="time-period"><h4>{title}</h4><div className="slot-grid">{open.map(t=><button className="chip" key={t} aria-pressed={time===t} onClick={()=>setTime(t)}>{clock(t)}</button>)}</div></section>}):<div className="pt-3"><p className="muted">No times are available on this day.</p><button className="btn outline mt-3" onClick={()=>setModal('wait')}>Join the waitlist</button></div>}
          </div>
        </section>
        <div className="dock"><div><section><strong>{label(selection.service)}</strong><p className="muted" aria-live="polite">{time!==null&&available(day,time)?`${date(days[day],{weekday:'short',day:'numeric',month:'short'})}, ${clock(time)}`:'Pick a time to continue'} · {money(total(selection))}</p></section><button className="btn primary" disabled={time===null||!available(day,time)} onClick={()=>go('review')}>Continue <Icon name="arrow"/></button></div></div>
      </>}
      {page==='review'&&time!==null&&<>
        <BookingHeader step={2} backLabel="Times" onBack={()=>go('time')}/>
        {intro(<>Review and <em>send</em></>,'Check your appointment details before sending your request.')}
        <div className="review-columns">
        <section className="booking-panel appointment-panel">
          <h2>Your appointment</h2>
          <p className="appointment-date">{date(days[day])} · {clock(time)}</p>
          <Summary rows={[...details(selection),['Total',<Price n={total(selection)}/>]]}/>
          <p className="muted mt-3">{TRANSPORT}</p>
        </section>
        <form noValidate className="form booking-panel appointment-panel" onSubmit={async e=>{
          e.preventDefault()
          if(!check(agreed))return
          if(sending)return
          setSending(true);setFallback('')
          try{await refreshBusy(true)}catch{} // someone else may have just taken this time
          if(!available(day,time)){setSending(false);go('time');setTime(null);setNotice('That time is no longer available. Please choose another.');return}
          const begin=stamp(days[day],time)
          let made
          try{made=await requestBooking({biz:SLUG,serviceId:SERVICE_IDS[selection.service],staffId:biz.staff[0].id,start:begin,end:begin+services[selection.service].min*60000,client:name.trim(),phone:toIntl(phone),status:biz.autoConfirm?'confirmed':'pending',source:'online',extras:[...(hasShape(selection.service)?[shapes[selection.shape]+' shape']:[]),...selection.extras.map(i=>extraName(selection,i))].join(', '),total:total(selection),sel:{shape:selection.shape,extras:selection.extras,qty:selection.qty}})}
          catch(e){setSending(false);const m=why(e);if(m==='slot_taken'){go('time');setTime(null);setNotice('That time is no longer available. Please choose another.')}
            else if(unreachable(e)&&biz.phone){
              // Don't lose the client: hand the whole request to Rose on WhatsApp instead.
              const svc=services[selection.service]
              const what=[['Toes','Removal'].includes(svc.group)?svc.name:`${svc.name} ${svc.group}`,...(hasShape(selection.service)?[shapes[selection.shape]+' shape']:[]),...selection.extras.map(i=>extraName(selection,i))].join(', ')
              setFallback(`https://wa.me/${biz.phone.replace(/\D/g,'')}?text=${encodeURIComponent(`Hi Rose, I’d like to book ${what} on ${date(days[day])} at ${clock(time)} (${money(total(selection))}). Name: ${name.trim()}. Phone: ${phone.trim()}.`)}`)
              setNotice('We couldn’t send your request just now. Send it to Rose on WhatsApp instead, with your details filled in, and she’ll confirm there.')
            }else setNotice(m);return}
          setSending(false)
          keepDetails()
          setMyCodes(list=>{const next=[...list,made.code];writeJSON(MINE,next);return next})
          setCode(made.code);go('sent',{replace:true,code:made.code})
        }}>
          <h2>Your details</h2>{fields}<h2 className="mt-2">Studio policies</h2>
          <div className="policy">{policies.map(([title,text])=><details key={title}><summary>{title}</summary><p>{text}</p></details>)}</div>
          <label className="check"><input id="f-policy" type="checkbox" checked={agreed} onChange={e=>{setAgreed(e.target.checked);if(e.target.checked)setErrors(x=>({...x,policy:''}))}} aria-invalid={!!errors.policy} aria-describedby={errors.policy?'e-policy':undefined}/>I've read the policies</label>{errors.policy&&<span id="e-policy" className="field-error">{errors.policy}</span>}
          <button className="btn primary" type="submit" disabled={sending} aria-busy={sending}>{sending?'Sending…':<>Send request <Icon name="arrow"/></>}</button><p className="muted text-center">No payment is taken now.</p>
        </form>
        </div>
      </>}
      {page==='sent'&&sent&&<>{back('Book another appointment','studio')}{intro(sent.status==='Cancelled'?'Booking cancelled':'Request sent',sent.status==='Cancelled'?'Your time has been released.':'Your appointment request is in.')}
        <section className="card ticket"><span className="badge" data-status={sent.status}>{sent.status==='Pending'?'Waiting for Rose to confirm':sent.status}</span><h2>{date(sent.day)}</h2><p className="text-2xl mb-3">{clock(sent.time)} <span className="muted text-sm">· Accra time</span></p><Summary rows={[...details(sent),['Total',<span className="total-cell"><Price n={total(sent)}/><small>Plus transport</small></span>],['Booking code',<span className="tracking-widest">{sent.code}</span>]]}/></section>
        {sent.status!=='Cancelled'&&<>
          <div className="ticket-actions">
            <button type="button" className="btn solid" onClick={()=>calendar(sent)}><CalGlyph/>Add to calendar</button>
            <a className="btn outline wa-btn" target="_blank" rel="noreferrer" href={`https://wa.me/${biz.phone?biz.phone.replace(/\D/g,''):''}?text=${encodeURIComponent(`Hi Rose, I’m checking on appointment ${sent.code}.`)}`}><WaGlyph/>WhatsApp Rose</a>
          </div>
          <section className="after-steps" aria-labelledby="next-h"><h2 id="next-h">What happens next</h2><ol>
            <li><strong>{sent.status==='Pending'?'Rose checks your request':'Your appointment is confirmed'}</strong><span>{sent.status==='Pending'?'She confirms it with you on WhatsApp.':'Rose will see you then. Message her on WhatsApp if anything changes.'}</span></li>
            <li><strong>Transport is added</strong><span>{TRANSPORT}</span></li>
          </ol></section>
          <div className="ticket-cancel"><p>Can’t make it?</p><button type="button" className="quiet danger" onClick={()=>setModal('cancel')}>Cancel booking</button></div>
        </>}
      </>}
      {notice&&<div className="notice" role="status"><p>{notice}</p>{fallback&&notice.startsWith('We couldn’t send')&&<a className="btn primary notice-wa" href={fallback} target="_blank" rel="noreferrer">Send it on WhatsApp <Icon name="up"/></a>}</div>}
    </main>}
    {draft&&<Dialog title="Customize your set" sheet sub={<><b>{['Toes','Removal'].includes(services[draft.service].group)?services[draft.service].name:`${services[draft.service].name} ${services[draft.service].group}`}</b> · {length(services[draft.service].min)} · {money(services[draft.service].price)}</>} close={()=>{setDraft(null);setDraftLook(null)}}>
      <div className="dialog-body">{draftLook!==null&&<p className="look-note">{work[draftLook]} look · change anything you like</p>}
      {hasShape(draft.service)&&<>
        <div className="opt-head"><h3>Shape</h3><span>Almond and stiletto +GH₵10</span></div>
        <div className="shape-tiles" role="group" aria-label="Nail shape">{shapes.map((shape,i)=><button type="button" className="shape-tile" aria-pressed={draft.shape===i} key={shape} onClick={()=>{setDraft({...draft,shape:i});setShapeOpen(true)}}>
          <span className="shape-pic">{shapePhotos.has(shape)?<img src={`${IMG}shape-${shape.toLowerCase()}-tile.webp`} alt="" width={200} height={200} decoding="async"/>:<Outline i={i} size={22}/>}</span>
          <span className="shape-name">{shape}</span><span className="shape-add">{i>2?'+GH₵10':''}</span></button>)}</div>
        {shapeOpen&&<div className="shape-view" onClick={()=>setShapeOpen(false)}>{shapePhotos.has(shapes[draft.shape])
          ?<img key={draft.shape} src={`${IMG}shape-${shapes[draft.shape].toLowerCase()}.webp`} alt={`${shapes[draft.shape]} nails done by Rose`} width={960} height={720} decoding="async"/>
          :<span key={draft.shape} className="shape-outline"><Outline i={draft.shape} size={64}/></span>}</div>}
      </>}
      {([['Whole set','Optional',(u:string)=>u==='set'],['Nail art','Priced by the nail',(u:string)=>u!=='set']] as const).map(([head,note,keep])=><section key={head} className="addon-group" aria-label={head}>
        <div className="opt-head"><h3>{head}</h3><span>{note}</span></div>
        <div className="addon-list">{extras.map(([title,,unit],i)=>{if(!keep(unit))return null;const on=draft.extras.includes(i),step=unit==='pair'?2:1,n=fingers(draft,i),setN=(v:number)=>setDraft({...draft,qty:{...draft.qty,[i]:v}});return <div key={title} className="addon-row" data-on={on||undefined}>
          <label className="addon"><input type="checkbox" checked={on} onChange={e=>setDraft({...draft,extras:e.target.checked?[...draft.extras,i]:draft.extras.filter(a=>a!==i)})}/><span className="addon-text"><span className="addon-name">{title}</span><span className="addon-price">{perUnit(i)}</span></span><span className="addon-tick" aria-hidden="true"><Icon name="check" size={16}/></span></label>
          {on&&unit!=='set'&&<div className="fingers" role="group" aria-label={`${title}: number of nails`}><span>Nails</span><button type="button" className="icon" aria-label={`Fewer nails for ${title}`} disabled={n<=step} onClick={()=>setN(n-step)}>−</button><output aria-live="polite">{n}</output><button type="button" className="icon" aria-label={`More nails for ${title}`} disabled={n+step>10} onClick={()=>setN(n+step)}>+</button><span className="fingers-cost">+{money(cost(draft,i))}</span></div>}</div>})}</div>
      </section>)}</div>
      <footer className="dialog-foot"><div><p className="sheet-total"><strong className="running-total" aria-live="polite"><Price n={total(draft)}/></strong><span>+ transport</span></p><p className="sheet-break">{(()=>{const shape=hasShape(draft.service)&&draft.shape>2?10:0,add=total(draft)-services[draft.service].price-shape;return [`Set ${services[draft.service].price}`,shape?`shape ${shape}`:'',add?`add-ons ${add}`:''].filter(Boolean).map((t,k)=><Fragment key={t}>{k?' · ':''}<span>{t}</span></Fragment>)})()}</p></div><button className="btn primary" onClick={()=>chooseOptions(draft)}>Pick a time <Icon name="arrow"/></button></footer>
    </Dialog>}
    {/* Gallery viewer: hidden for now with the gallery page.
    {photo!==null&&<Dialog title={work[photo]} close={()=>setPhoto(null)}><div className="dialog-body lightbox"><Photo i={photo} key={photo}/><div className="section-row mt-3"><button className="icon" aria-label="Previous photo" onClick={()=>setPhoto((photo+5)%6)}><Icon name="back"/></button><span>{photo+1} / 6</span><button className="icon" aria-label="Next photo" onClick={()=>setPhoto((photo+1)%6)}><Icon name="arrow"/></button></div><div className="look-detail mt-3"><div><p>{lookText(photo)}</p><p className="muted">{money(total(looks[photo]))} · {length(services[looks[photo].service].min)}</p></div><button className="btn primary" onClick={()=>bookLook(photo)}>Book this look <Icon name="arrow"/></button></div></div></Dialog>} */}
    {modal==='wait'&&<Dialog title="Join the waitlist" close={()=>setModal(null)}><form noValidate className="dialog-body form" onSubmit={e=>{e.preventDefault();if(!check())return
      const item={biz:SLUG,day:days[day],serviceId:SERVICE_IDS[selection.service],client:name.trim(),phone:toIntl(phone)}
      if(getState().waitlist.some(w=>w.biz===SLUG&&w.day===item.day&&w.phone===item.phone&&w.serviceId===item.serviceId))setNotice('You’re already on the waitlist for this day.')
      else{joinWait(item).then(()=>{keepDetails();setNotice(`You joined the waitlist for ${date(item.day)}. Rose will message you on WhatsApp if a time opens up.`)},e=>setNotice(why(e)))}
      setModal(null)}}>
      <p>{date(days[day])} · {label(selection.service)}</p>{fields}<button className="btn primary">Join waitlist</button></form></Dialog>}
    {modal==='cancel'&&sent&&<Dialog title="Cancel this booking?" close={()=>setModal(null)}><div className="dialog-body"><p>Your appointment time will be released.</p><div className="stack-actions mt-4"><button type="button" className="btn solid" onClick={()=>setModal(null)}>Keep booking</button><button type="button" className="btn outline danger" onClick={()=>{cancelTicket(sent.code).then(()=>{setModal(null);setNotice(`Booking ${sent.code} cancelled.`)},e=>{setModal(null);setNotice(why(e))})}}>Yes, cancel</button></div></div></Dialog>}
    {nav&&<SiteNav close={()=>setNav(false)} links={[
      ['Book an appointment',()=>{setNav(false);requestAnimationFrame(()=>go('studio'))}],
      ['Recent sets',()=>{setNav(false);requestAnimationFrame(()=>toSection('work'))}],
      ['How booking works',()=>{setNav(false);requestAnimationFrame(()=>toSection('how'))}],
      ['Owner: my bookings',()=>{window.location.href='admin/'}],
    ]}/>}
    {modal==='policies'&&<Dialog title="Studio policies" close={()=>setModal(null)}><div className="dialog-body"><dl className="policy-list">{policies.map(([title,text])=><div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl></div></Dialog>}
  </>
}
