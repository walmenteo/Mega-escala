import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Save, ShieldCheck, Trash2, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props={userId:string;fullName:string}
type Rule={weekday:number;period:string;is_available:boolean}
type Block={id:string;available_date:string;period:string;is_available:boolean;notes:string|null}
type MonthlyRule={day_pattern:'even'|'odd';period:string;is_available:boolean}
const days=[{value:0,label:'Domingo'},{value:1,label:'Segunda-feira'},{value:2,label:'Terça-feira'},{value:3,label:'Quarta-feira'},{value:4,label:'Quinta-feira'},{value:5,label:'Sexta-feira'},{value:6,label:'Sábado'}]
const periods=[{value:'all_day',label:'Dia inteiro'},{value:'morning',label:'Manhã'},{value:'afternoon',label:'Tarde'},{value:'evening',label:'Noite'}]
const dateKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const monthLabel=(d:Date)=>d.toLocaleDateString('pt-BR',{month:'long',year:'numeric'})

export default function VolunteerPreferences({userId,fullName}:Props){
 const [rules,setRules]=useState<Rule[]>([])
 const [blocks,setBlocks]=useState<Block[]>([])
 const [monthlyRules,setMonthlyRules]=useState<MonthlyRule[]>([])
 const [maxMonthly,setMaxMonthly]=useState(4)
 const [avoidConsecutive,setAvoidConsecutive]=useState(true)
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1))
 const [selectedDates,setSelectedDates]=useState<string[]>([])
 const [period,setPeriod]=useState('all_day')
 const [patternPeriod,setPatternPeriod]=useState('all_day')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  const [r,a,p,m]=await Promise.all([
   supabase.from('volunteer_recurring_rules').select('weekday,period,is_available').eq('user_id',userId),
   supabase.from('volunteer_availability').select('id,available_date,period,is_available,notes').eq('user_id',userId).eq('is_available',false).order('available_date'),
   supabase.from('profiles').select('max_monthly_assignments,avoid_consecutive_days').eq('id',userId).single(),
   supabase.from('volunteer_monthly_rules').select('day_pattern,period,is_available').eq('user_id',userId)
  ])
  if(r.error||a.error||p.error||m.error){setError('Não foi possível carregar suas preferências. Confira se a migração 0005 foi executada.');return}
  setRules((r.data??[]) as Rule[]);setBlocks((a.data??[]) as Block[])
  setMaxMonthly(p.data.max_monthly_assignments??4);setAvoidConsecutive(p.data.avoid_consecutive_days??true)
  setMonthlyRules((m.data??[]) as MonthlyRule[])
 },[userId])
 useEffect(()=>{load()},[load])

 async function toggleWeeklyDay(weekday:number,unavailable:boolean){
  if(!supabase)return
  setError('');setNotice('')
  const previous=rules
  setRules(old=>unavailable?[...old.filter(r=>!(r.weekday===weekday&&r.period==='all_day')),{weekday,period:'all_day',is_available:false}]:old.filter(r=>!(r.weekday===weekday&&r.period==='all_day')))
  const result=unavailable
   ?await supabase.from('volunteer_recurring_rules').upsert({user_id:userId,weekday,period:'all_day',is_available:false},{onConflict:'user_id,weekday,period'})
   :await supabase.from('volunteer_recurring_rules').delete().eq('user_id',userId).eq('weekday',weekday).eq('period','all_day')
  if(result.error){setRules(previous);setError('Não foi possível salvar a regra semanal: '+result.error.message)}
 }
 async function toggleParity(pattern:'even'|'odd',unavailable:boolean){
  if(!supabase)return
  setBusy(true);setError('');setNotice('')
  const previous=monthlyRules
  setMonthlyRules(old=>unavailable?[...old.filter(r=>!(r.day_pattern===pattern&&r.period===patternPeriod)),{day_pattern:pattern,period:patternPeriod,is_available:false}]:old.filter(r=>!(r.day_pattern===pattern&&r.period===patternPeriod)))
  const result=unavailable
   ?await supabase.from('volunteer_monthly_rules').upsert({user_id:userId,day_pattern:pattern,period:patternPeriod,is_available:false},{onConflict:'user_id,day_pattern,period'})
   :await supabase.from('volunteer_monthly_rules').delete().eq('user_id',userId).eq('day_pattern',pattern).eq('period',patternPeriod)
  if(result.error){setMonthlyRules(previous);setError('Não foi possível salvar a regra de dias pares/ímpares: '+result.error.message)}
  else setNotice('Regra mensal atualizada.')
  setBusy(false)
 }
 async function saveLimits(){
  if(!supabase)return
  setBusy(true);setError('');setNotice('')
  const {error:e}=await supabase.from('profiles').update({max_monthly_assignments:maxMonthly,avoid_consecutive_days:avoidConsecutive}).eq('id',userId)
  if(e)setError('Não foi possível salvar os limites: '+e.message)
  else setNotice('Preferências de escala salvas.')
  setBusy(false)
 }
 const calendarCells=useMemo(()=>{
  const first=new Date(month.getFullYear(),month.getMonth(),1),offset=first.getDay()
  const total=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
  return [...Array(offset).fill(null),...Array.from({length:total},(_,i)=>dateKey(new Date(month.getFullYear(),month.getMonth(),i+1)))]
 },[month])
 function toggleDate(day:string){setSelectedDates(old=>old.includes(day)?old.filter(d=>d!==day):[...old,day].sort())}
 async function saveSelectedDates(){
  if(!supabase||!selectedDates.length)return
  setBusy(true);setError('');setNotice('')
  const rows=selectedDates.map(available_date=>({user_id:userId,available_date,period,is_available:false,notes:'Indisponibilidade selecionada no calendário'}))
  const {data,error:e}=await supabase.from('volunteer_availability').upsert(rows,{onConflict:'user_id,available_date,period'}).select('id,available_date,period,is_available,notes')
  if(e)setError('Não foi possível salvar as datas selecionadas: '+e.message)
  else{
   setBlocks(old=>[...old.filter(b=>!(selectedDates.includes(b.available_date)&&b.period===period)),...((data??[]) as Block[])].sort((a,b)=>a.available_date.localeCompare(b.available_date)))
   setNotice(selectedDates.length+' data(s) registrada(s) como indisponível(is).');setSelectedDates([])
  }
  setBusy(false)
 }
 async function removeBlock(block:Block){
  if(!supabase)return
  const {error:e}=await supabase.from('volunteer_availability').delete().eq('id',block.id)
  if(e)setError('Não foi possível remover: '+e.message)
  else setBlocks(old=>old.filter(b=>b.id!==block.id))
 }
 const currentPattern=(pattern:'even'|'odd')=>monthlyRules.some(r=>r.day_pattern===pattern&&r.period===patternPeriod&&!r.is_available)
 const groupedBlocks=useMemo(()=>blocks.reduce<Record<string,Block[]>>((acc,b)=>{(acc[b.available_date]??=[]).push(b);return acc},{}),[blocks])

 return <section className="panel volunteer-preferences">
  <div className="schedule-section-title"><ShieldCheck size={19}/><div><strong>Meu perfil e disponibilidade</strong><small>Preferências de escala de {fullName}</small></div></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  <div className="preference-section"><h3>Regras para dias do mês</h3><p>Escolha se você não pode servir em dias pares ou ímpares. A regra pode valer para o dia inteiro ou somente para um período.</p><label>Período da indisponibilidade<select value={patternPeriod} onChange={e=>setPatternPeriod(e.target.value)}>{periods.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label><div className="parity-options"><label><input type="checkbox" checked={currentPattern('even')} onChange={e=>toggleParity('even',e.target.checked)} disabled={busy}/> Não posso em dias pares</label><label><input type="checkbox" checked={currentPattern('odd')} onChange={e=>toggleParity('odd',e.target.checked)} disabled={busy}/> Não posso em dias ímpares</label></div></div>
  <div className="preference-section"><h3><CalendarDays size={17}/> Escolher datas no calendário</h3><p>Toque em vários dias para selecioná-los. Depois escolha se a indisponibilidade será o dia todo, manhã, tarde ou noite.</p><div className="calendar-toolbar"><button type="button" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={17}/></button><strong>{monthLabel(month)}</strong><button type="button" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={17}/></button></div><div className="calendar-weekdays">{['D','S','T','Q','Q','S','S'].map((d,i)=><span key={i}>{d}</span>)}</div><div className="calendar-multi">{calendarCells.map((day,i)=>day?<button type="button" key={day} className={selectedDates.includes(day)?'selected':''} onClick={()=>toggleDate(day)}>{Number(day.slice(8,10))}</button>:<span key={'blank-'+i}/>)}</div><p className="calendar-selection-summary">{selectedDates.length?selectedDates.length+' dia(s) selecionado(s)':'Nenhuma data selecionada'}</p><div className="availability-add"><select value={period} onChange={e=>setPeriod(e.target.value)}>{periods.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select><button className="primary-button" onClick={saveSelectedDates} disabled={!selectedDates.length||busy}><Save size={15}/> Salvar datas selecionadas</button></div></div>
  <div className="preference-section"><h3>Indisponibilidades cadastradas</h3>{blocks.length===0?<p className="preference-empty">Nenhuma data específica cadastrada.</p>:<div className="availability-list">{Object.entries(groupedBlocks).map(([day,items])=><div className="availability-day-group" key={day}><strong>{new Date(day+'T12:00:00').toLocaleDateString('pt-BR')}</strong>{items.map(block=><span key={block.id}>{periods.find(p=>p.value===block.period)?.label??block.period}<button onClick={()=>removeBlock(block)} aria-label="Remover indisponibilidade"><Trash2 size={14}/></button></span>)}</div>)}</div>}</div>
  <div className="preference-section"><h3>Disponibilidade semanal (opcional)</h3><p>Se houver um dia da semana em que você nunca pode servir, marque aqui.</p><div className="weekly-availability">{days.map(day=><label key={day.value}><input type="checkbox" checked={rules.some(r=>r.weekday===day.value&&r.period==='all_day'&&!r.is_available)} onChange={e=>toggleWeeklyDay(day.value,e.target.checked)}/><span>{day.label}</span><small>Indisponível</small></label>)}</div></div>
  <div className="preference-section"><h3>Limites e equilíbrio</h3><p>O sistema distribui as escalas de forma equilibrada, respeitando o máximo de escalas que você aceita por mês.</p><div className="preference-limits"><label>Máximo de escalas por mês<select value={maxMonthly} onChange={e=>setMaxMonthly(Number(e.target.value))}>{Array.from({length:12},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} {n===1?'escala':'escalas'}</option>)}</select></label><label className="toggle-preference"><input type="checkbox" checked={avoidConsecutive} onChange={e=>setAvoidConsecutive(e.target.checked)}/> Evitar escalas em dias consecutivos</label></div><button className="primary-button" onClick={saveLimits} disabled={busy}><Save size={16}/>{busy?'Salvando...':'Salvar limites e preferências'}</button></div>
 </section>
}
