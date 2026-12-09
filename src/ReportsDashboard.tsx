import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, CheckCircle2, Clock3, RefreshCw, Users, UserX, AlertTriangle, BarChart3 } from 'lucide-react'
import { supabase } from './lib/supabase'
import './ReportsDashboard.css'

type EventRow={id:string;title:string;starts_at:string;ends_at:string}
type Position={id:string;event_id:string;function_id:string;required_slots:number}
type Assignment={id:string;event_id:string;event_position_id:string;volunteer_id:string;slot_number:number;status:string}
type Person={id:string;full_name:string;active:boolean}
type AbsenceRow={id:string;assignment_id:string;requester_id:string;status:string}
type ChurchFunction={id:string;name:string}
type PersonMetric={id:string;name:string;active:boolean;assigned:number;confirmed:number;declined:number}
type FunctionMetric={id:string;name:string;required:number;filled:number;declined:number}
const monthValue=(date:Date)=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')
const monthBounds=(value:string)=>{const [year,month]=value.split('-').map(Number);return {start:new Date(year,month-1,1),end:new Date(year,month,1)}}
const percent=(value:number,total:number)=>total?Math.round(value/total*100):0
export default function ReportsDashboard(){
 const [month,setMonth]=useState(monthValue(new Date()))
 const [loading,setLoading]=useState(true),[error,setError]=useState('')
 const [events,setEvents]=useState<EventRow[]>([]),[positions,setPositions]=useState<Position[]>([]),[assignments,setAssignments]=useState<Assignment[]>([]),[absences,setAbsences]=useState<AbsenceRow[]>([])
 const [people,setPeople]=useState<Person[]>([]),[functions,setFunctions]=useState<ChurchFunction[]>([])
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {start,end}=monthBounds(month)
  const [ev,pe,fn,pr]=await Promise.all([
   supabase.from('events').select('id,title,starts_at,ends_at').eq('status','published').gte('starts_at',start.toISOString()).lt('starts_at',end.toISOString()).order('starts_at'),
   supabase.from('profiles').select('id,full_name,active').order('full_name'),
   supabase.from('church_functions').select('id,name').order('display_order'),
   supabase.from('event_positions').select('id,event_id,function_id,required_slots')
  ])
  if(ev.error||pe.error||fn.error||pr.error){setError('Não foi possível carregar os indicadores: '+(ev.error||pe.error||fn.error||pr.error)?.message);setLoading(false);return}
  const eventRows=(ev.data??[]) as EventRow[],eventIds=eventRows.map(e=>e.id)
  let assignmentRows:Assignment[]=[]
  let positionRows=(pr.data??[]) as Position[]
  if(eventIds.length){
   positionRows=positionRows.filter(p=>eventIds.includes(p.event_id))
   const {data:ar,error:ae}=await supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status').in('event_id',eventIds)
   if(ae){setError('Não foi possível carregar as designações: '+ae.message);setLoading(false);return}
   assignmentRows=(ar??[]) as Assignment[]
  }else positionRows=[]
  let absenceRows:AbsenceRow[]=[]
  if(assignmentRows.length){
   const {data:absenceData,error:absenceError}=await supabase.from('absence_requests').select('id,assignment_id,requester_id,status').in('assignment_id',assignmentRows.map(a=>a.id))
   if(absenceError){setError('Não foi possível carregar as recusas: '+absenceError.message);setLoading(false);return}
   absenceRows=(absenceData??[]) as AbsenceRow[]
  }
  setEvents(eventRows);setPositions(positionRows);setAssignments(assignmentRows);setAbsences(absenceRows)
  setPeople((pe.data??[]) as Person[]);setFunctions((fn.data??[]) as ChurchFunction[])
  setLoading(false)
 },[month])
 useEffect(()=>{load()},[load])
 const metrics=useMemo(()=>{
  const active=assignments.filter(a=>['assigned','confirmed'].includes(a.status))
  const confirmed=assignments.filter(a=>a.status==='confirmed').length
  const waiting=assignments.filter(a=>a.status==='assigned').length
  const assignmentById=new Map(assignments.map(a=>[a.id,a]))
  const monthAbsences=absences.filter(a=>assignmentById.has(a.assignment_id))
  const declined=monthAbsences.length
  const pending=assignments.filter(a=>a.status==='pending_resolution').length
  const required=positions.reduce((sum,p)=>sum+p.required_slots,0)
  const filled=positions.reduce((sum,p)=>sum+new Set(active.filter(a=>a.event_position_id===p.id).map(a=>a.slot_number)).size,0)
  const vacancies=Math.max(0,required-filled)
  const personRows:PersonMetric[]=people.map(person=>{
   const own=assignments.filter(a=>a.volunteer_id===person.id)
   return {id:person.id,name:person.full_name,active:person.active,assigned:own.filter(a=>['assigned','confirmed'].includes(a.status)).length,confirmed:own.filter(a=>a.status==='confirmed').length,declined:monthAbsences.filter(a=>a.requester_id===person.id).length}
  }).filter(p=>p.assigned||p.declined).sort((a,b)=>b.assigned-a.assigned||a.name.localeCompare(b.name))
  const functionRows:FunctionMetric[]=functions.map(fn=>{
   const ps=positions.filter(p=>p.function_id===fn.id),ids=ps.map(p=>p.id),own=assignments.filter(a=>ids.includes(a.event_position_id))
   const slots=ps.reduce((sum,p)=>sum+p.required_slots,0)
   const filledSlots=ps.reduce((sum,p)=>sum+new Set(active.filter(a=>a.event_position_id===p.id).map(a=>a.slot_number)).size,0)
   return {id:fn.id,name:fn.name,required:slots,filled:filledSlots,declined:monthAbsences.filter(a=>{const assignment=assignmentById.get(a.assignment_id);return !!assignment&&ids.includes(assignment.event_position_id)}).length}
  }).filter(f=>f.required||f.declined).sort((a,b)=>b.required-a.required)
  return {eventCount:events.length,required,filled,vacancies,confirmed,waiting,declined,pending,confirmationRate:percent(confirmed,confirmed+waiting),people:personRows,functions:functionRows,maxPerson:Math.max(1,...personRows.map(p=>p.assigned))}
 },[absences,assignments,events,functions,people,positions])
 const monthLabel=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(monthBounds(month).start)
 return <section className="reports-page">
  <div className="schedule-heading reports-heading"><div><span className="eyebrow">GESTÃO E ACOMPANHAMENTO</span><h2>Relatórios e indicadores</h2><p>Acompanhe a participação da equipe e a cobertura das escalas por mês.</p></div><button className="secondary-button schedule-refresh" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
  <div className="reports-filter"><label htmlFor="report-month">Período do relatório</label><input id="report-month" type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/><span>Exibindo dados de {monthLabel}.</span></div>
  {error&&<p className="feedback error">{error}</p>}
  {loading?<div className="empty-state"><RefreshCw className="spin" size={24}/><strong>Calculando indicadores...</strong></div>:<>
   <div className="report-kpis">
    <article className="report-kpi"><span><CalendarDays size={17}/>Eventos publicados</span><strong>{metrics.eventCount}</strong><small>No período selecionado</small></article>
    <article className="report-kpi"><span><Users size={17}/>Designações preenchidas</span><strong>{metrics.filled}<small> / {metrics.required}</small></strong><small>Vagas ocupadas no período</small></article>
    <article className="report-kpi"><span><CheckCircle2 size={17}/>Presenças confirmadas</span><strong>{metrics.confirmed}</strong><small>{metrics.confirmationRate}% das respostas confirmadas</small></article>
    <article className="report-kpi report-kpi-alert"><span><AlertTriangle size={17}/>Vagas em aberto</span><strong>{metrics.vacancies}</strong><small>{metrics.pending} aguardando resolução</small></article>
   </div>
   <div className="reports-two-columns">
    <section className="panel report-panel"><div className="report-panel-heading"><div><span className="eyebrow">PARTICIPAÇÃO</span><h3>Escalas por pessoa</h3></div><Users size={19}/></div>
     {metrics.people.length?<div className="report-person-list">{metrics.people.map(p=><div className="report-person-row" key={p.id}><div className="report-person-name"><strong>{p.name}</strong>{!p.active&&<small>Cadastro inativo</small>}</div><div className="report-bar-track"><span style={{width:percent(p.assigned,metrics.maxPerson)+'%'}}/></div><strong className="report-number">{p.assigned}</strong><small className="report-subnumber">{p.confirmed} confirmada(s) · {p.declined} recusa(s)</small></div>)}</div>:<div className="report-empty">Ainda não há designações neste mês.</div>}
    </section>
    <section className="panel report-panel"><div className="report-panel-heading"><div><span className="eyebrow">COBERTURA</span><h3>Distribuição por função</h3></div><BarChart3 size={19}/></div>
     {metrics.functions.length?<div className="report-function-list">{metrics.functions.map(f=><div className="report-function-row" key={f.id}><div><strong>{f.name}</strong><span>{f.filled} de {f.required} vagas preenchidas</span></div><div className="report-bar-track"><span style={{width:percent(f.filled,f.required)+'%'}}/></div><small>{f.required?percent(f.filled,f.required):0}%</small><em>{f.declined} recusa(s)</em></div>)}</div>:<div className="report-empty">Não há funções escaladas neste mês.</div>}
    </section>
   </div>
   <section className="panel report-summary"><div className="report-panel-heading"><div><span className="eyebrow">RESPOSTAS DA EQUIPE</span><h3>Situação das designações</h3></div><Activity size={19}/></div><div className="report-status-grid"><div><CheckCircle2 size={17}/><strong>{metrics.confirmed}</strong><span>Confirmadas</span></div><div><Clock3 size={17}/><strong>{metrics.waiting}</strong><span>Aguardando resposta</span></div><div><UserX size={17}/><strong>{metrics.declined}</strong><span>Recusadas</span></div><div><AlertTriangle size={17}/><strong>{metrics.vacancies}</strong><span>Vagas não preenchidas</span></div></div></section>
   <p className="reports-footnote">Os indicadores consideram eventos publicados cuja data de início pertence ao mês selecionado. Designações recusadas não são contabilizadas como vagas preenchidas.</p>
  </>}
 </section>
}
