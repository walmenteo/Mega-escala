import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, CalendarDays, ClipboardList, RefreshCw, Search, History, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import './HistoryAudit.css'

type EventRow={id:string;title:string;starts_at:string;ends_at:string;status:string;created_at:string}
type Position={id:string;event_id:string;function_id:string;required_slots:number}
type Assignment={id:string;event_id:string;event_position_id:string;volunteer_id:string;slot_number:number;status:string;assigned_by:string|null;confirmed_at:string|null}
type Person={id:string;full_name:string}
type Fn={id:string;name:string}
type AuditRow={id:number;actor_id:string|null;action:string;entity_type:string;entity_id:string|null;details:Record<string,unknown>;created_at:string}
const monthValue=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')
const bounds=(v:string)=>{const [y,m]=v.split('-').map(Number);return {start:new Date(y,m-1,1),end:new Date(y,m,1)}}
const dateTime=(v:string)=>new Date(v).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})
const statusLabel=(v:string)=>({published:'Publicada',cancelled:'Cancelada',draft:'Rascunho',assigned:'Aguardando resposta',confirmed:'Presença confirmada',cannot_attend:'Não poderá comparecer',pending_resolution:'Aguardando resolução'}[v]??v)
const actionLabel=(v:string)=>({decline_assignment:'Recusa de escala',claim_open_schedule_slot:'Vaga assumida',create_event:'Evento criado',update_event:'Evento alterado',publish_event:'Evento publicado',cancel_event:'Evento cancelado',delete_event:'Evento excluído',create_function:'Função criada',update_function:'Função alterada',deactivate_function:'Função desativada',create_user:'Usuário criado',update_user_profile:'Cadastro atualizado',reset_password:'Senha redefinida',set_active:'Status de usuário alterado',delete_user:'Usuário excluído'}[v]??v.replaceAll('_',' '))
export default function HistoryAudit(){
 const [month,setMonth]=useState(monthValue(new Date())),[tab,setTab]=useState<'history'|'audit'>('history'),[search,setSearch]=useState('')
 const [events,setEvents]=useState<EventRow[]>([]),[positions,setPositions]=useState<Position[]>([]),[assignments,setAssignments]=useState<Assignment[]>([]),[people,setPeople]=useState<Record<string,string>>({}),[functions,setFunctions]=useState<Record<string,string>>({}),[audits,setAudits]=useState<AuditRow[]>([])
 const [loading,setLoading]=useState(true),[error,setError]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {start,end}=bounds(month)
  const [ev,au,ps,fs]=await Promise.all([
   supabase.from('events').select('id,title,starts_at,ends_at,status,created_at').gte('starts_at',start.toISOString()).lt('starts_at',end.toISOString()).order('starts_at',{ascending:false}),
   supabase.from('audit_logs').select('id,actor_id,action,entity_type,entity_id,details,created_at').gte('created_at',start.toISOString()).lt('created_at',end.toISOString()).order('created_at',{ascending:false}).limit(300),
   supabase.from('profiles').select('id,full_name'),
   supabase.from('church_functions').select('id,name')
  ])
  if(ev.error||au.error||ps.error||fs.error){setError('Não foi possível carregar o histórico/auditoria: '+(ev.error||au.error||ps.error||fs.error)?.message);setLoading(false);return}
  const eventRows=(ev.data??[]) as EventRow[],ids=eventRows.map(e=>e.id)
  let posRows:Position[]=[],assRows:Assignment[]=[]
  if(ids.length){
   const [p,a]=await Promise.all([supabase.from('event_positions').select('id,event_id,function_id,required_slots').in('event_id',ids),supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status,assigned_by,confirmed_at').in('event_id',ids)])
   if(p.error||a.error){setError('Falha ao carregar participantes das escalas: '+(p.error||a.error)?.message);setLoading(false);return}
   posRows=(p.data??[]) as Position[];assRows=(a.data??[]) as Assignment[]
  }
  setEvents(eventRows);setPositions(posRows);setAssignments(assRows)
  setPeople(Object.fromEntries(((ps.data??[]) as Person[]).map(p=>[p.id,p.full_name])))
  setFunctions(Object.fromEntries(((fs.data??[]) as Fn[]).map(f=>[f.id,f.name])))
  setAudits((au.data??[]) as AuditRow[]);setLoading(false)
 },[month])
 useEffect(()=>{void load()},[load])
 const filteredEvents=useMemo(()=>events.filter(e=>(e.title+' '+statusLabel(e.status)).toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),[events,search])
 const filteredAudits=useMemo(()=>audits.filter(a=>(actionLabel(a.action)+' '+a.entity_type+' '+(a.entity_id??'')+' '+(people[a.actor_id??'']??'')).toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),[audits,people,search])
 const monthLabel=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(bounds(month).start)
 return <section className="history-audit-page">
  <div className="schedule-heading"><div><span className="eyebrow">TRANSPARÊNCIA E RASTREABILIDADE</span><h2>Histórico e auditoria</h2><p>Consulte escalas anteriores e registros de atividades do sistema.</p></div><button className="secondary-button schedule-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
  <div className="history-toolbar"><label>Período <input type="month" value={month} onChange={e=>e.target.value&&setMonth(e.target.value)}/></label><div className="history-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar evento, pessoa ou ação"/></div></div>
  <div className="history-tabs"><button className={tab==='history'?'selected':''} onClick={()=>setTab('history')}><History size={16}/> Histórico de escalas</button><button className={tab==='audit'?'selected':''} onClick={()=>setTab('audit')}><ShieldCheck size={16}/> Auditoria do sistema</button></div>
  {error&&<p className="feedback error">{error}</p>}
  {loading?<div className="empty-state"><RefreshCw className="spin" size={24}/><strong>Carregando registros...</strong></div>:tab==='history'?<div className="history-list">{filteredEvents.map(event=>{
   const eventPositions=positions.filter(p=>p.event_id===event.id)
   const eventAssignments=assignments.filter(a=>a.event_id===event.id)
   return <article className="panel history-event" key={event.id}><div className="history-event-head"><div><span className="eyebrow">{dateTime(event.starts_at)}</span><h3>{event.title}</h3></div><span className={'status-pill '+(event.status==='published'?'status-active':'status-off')}>{statusLabel(event.status)}</span></div><div className="history-event-meta"><span><CalendarDays size={14}/> Término: {dateTime(event.ends_at)}</span><span><ClipboardList size={14}/> {eventPositions.length} função(ões)</span><span>{eventAssignments.filter(a=>['assigned','confirmed'].includes(a.status)).length} designação(ões) ativas</span></div>
    {eventPositions.map(pos=><div className="history-function" key={pos.id}><strong>{functions[pos.function_id]??'Função'} · {pos.required_slots} vaga(s)</strong>{eventAssignments.filter(a=>a.event_position_id===pos.id).sort((a,b)=>a.slot_number-b.slot_number).map(a=><div className="history-assignment" key={a.id}><span>{people[a.volunteer_id]??'Usuário não disponível'} <small>· posição {a.slot_number}</small></span><span className={'status-pill '+(a.status==='confirmed'?'status-active':'status-off')}>{statusLabel(a.status)}</span></div>)}</div>)}
    {!eventPositions.length&&<p className="history-muted">Não há funções registradas neste evento.</p>}
   </article>
  })}{!filteredEvents.length&&<div className="empty-state"><History size={25}/><strong>Nenhum evento encontrado</strong><p>Não há eventos nesse mês ou com esse termo de busca.</p></div>}</div>:<div className="audit-list">{filteredAudits.map(a=><article className="panel audit-row" key={a.id}><div className="audit-icon"><Activity size={17}/></div><div className="audit-content"><div><strong>{actionLabel(a.action)}</strong><span className="audit-entity">{a.entity_type}{a.entity_id?' · '+a.entity_id.slice(0,12):''}</span></div><p>Responsável: {a.actor_id?(people[a.actor_id]??'Usuário não disponível'):'Sistema'}</p>{Object.keys(a.details??{}).length>0&&<details><summary>Ver detalhes do registro</summary><pre>{JSON.stringify(a.details,null,2)}</pre></details>}<small>{dateTime(a.created_at)}</small></div></article>)}{!filteredAudits.length&&<div className="empty-state"><ShieldCheck size={25}/><strong>Nenhum registro de auditoria encontrado</strong><p>Não há registros para o período selecionado. A auditoria só exibe ações que foram efetivamente registradas.</p></div>}</div>}
  <p className="history-footnote">Exibindo {tab==='history'?filteredEvents.length:filteredAudits.length} registro(s) em {monthLabel}. Os registros de auditoria existentes são preservados; esta tela não permite apagá-los nem alterá-los.</p>
 </section>
}
