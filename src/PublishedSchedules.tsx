import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, CalendarCheck, RefreshCw, Users, Clock3, AlertCircle, CheckCircle2, UserPlus, XCircle } from 'lucide-react'
import { supabase } from './lib/supabase'
type Props={userId:string;mode:'mine'|'general';isVolunteer:boolean}
type EventRow={id:string;title:string;description:string|null;starts_at:string;ends_at:string}
type Position={id:string;event_id:string;function_id:string;required_slots:number;priority:number}
type Assignment={id:string;event_id:string;event_position_id:string;volunteer_id:string;slot_number:number;status:string;confirmed_at:string|null}
type Person={id:string;full_name:string}
type ChurchFunction={id:string;name:string}
type Row={position:Position;functionName:string;assignments:Assignment[]}
const label=(s:string)=>s==='confirmed'?'Presença confirmada':s==='cannot_attend'?'Recusou a escala':s==='pending_resolution'?'Aguardando resolução':'Aguardando resposta'
export default function PublishedSchedules({userId,mode,isVolunteer}:Props){
 const [events,setEvents]=useState<EventRow[]>([]),[rows,setRows]=useState<Row[]>([]),[people,setPeople]=useState<Record<string,string>>({})
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [declining,setDeclining]=useState<Assignment|null>(null),[reason,setReason]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:ev,error:ee}=await supabase.from('events').select('id,title,description,starts_at,ends_at').eq('status','published').gte('starts_at',new Date().toISOString()).order('starts_at')
  if(ee){setError('Não foi possível carregar os eventos: '+ee.message);setLoading(false);return}
  const es=(ev??[]) as EventRow[];setEvents(es)
  if(!es.length){setRows([]);setPeople({});setLoading(false);return}
  const ids=es.map(e=>e.id)
  const [pr,ar,fr]=await Promise.all([
   supabase.from('event_positions').select('id,event_id,function_id,required_slots,priority').in('event_id',ids).order('priority'),
   supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status,confirmed_at').in('event_id',ids),
   supabase.from('church_functions').select('id,name')
  ])
  if(pr.error||ar.error||fr.error){setError('Falha ao carregar os detalhes: '+(pr.error||ar.error||fr.error)?.message);setLoading(false);return}
  const as=(ar.data??[]) as Assignment[], idsPeople=[...new Set(as.map(a=>a.volunteer_id))]
  const {data:ps,error:pe}=idsPeople.length?await supabase.from('profiles').select('id,full_name').in('id',idsPeople):{data:[],error:null}
  if(pe){setError('Falha ao carregar nomes: '+pe.message);setLoading(false);return}
  setPeople(Object.fromEntries(((ps??[]) as Person[]).map(p=>[p.id,p.full_name])))
  const fn=new Map(((fr.data??[]) as ChurchFunction[]).map(f=>[f.id,f.name]))
  setRows(((pr.data??[]) as Position[]).map(position=>({position,functionName:fn.get(position.function_id)??'Função',assignments:as.filter(a=>a.event_position_id===position.id)})))
  setLoading(false)
 },[])
 useEffect(()=>{load()},[load])
 const eventRows=useMemo(()=>events.map(event=>({event,rows:rows.filter(r=>r.position.event_id===event.id)})).filter(x=>mode==='general'||x.rows.some(r=>r.assignments.some(a=>a.volunteer_id===userId))),[events,rows,mode,userId])
 async function confirm(a:Assignment){
  if(!supabase)return
  setBusy(a.id);setError('');setNotice('')
  const {data,error:e}=await supabase.from('assignments').update({status:'confirmed',confirmed_at:new Date().toISOString()}).eq('id',a.id).eq('volunteer_id',userId).eq('status','assigned').select('id').maybeSingle()
  if(e||!data)setError('Não foi possível confirmar: '+(e?.message??'Atualize a escala e tente novamente.'))
  else{setNotice('Presença confirmada. Obrigado por responder à convocação!');await load()}
  setBusy('')
 }
 async function decline(){
  if(!supabase||!declining)return
  setBusy(declining.id);setError('');setNotice('')
  const {data,error:e}=await supabase.rpc('respond_to_assignment',{p_assignment_id:declining.id,p_reason:reason.trim()||null})
  if(e)setError('Não foi possível registrar a recusa: '+e.message)
  else{setNotice(data?.replacement_found?'Recusa registrada. O sistema encontrou uma pessoa para cobrir a vaga.':'Recusa registrada. A vaga ficou aberta para candidatura da equipe.');setDeclining(null);setReason('');await load()}
  setBusy('')
 }
 async function claim(positionId:string,slot:number){
  if(!supabase)return
  const key=positionId+':'+slot;setBusy(key);setError('');setNotice('')
  const {error:e}=await supabase.rpc('claim_open_schedule_slot',{p_event_position_id:positionId,p_slot_number:slot})
  if(e)setError('Não foi possível ocupar a vaga: '+e.message)
  else{setNotice('Pronto! A vaga foi vinculada à sua escala.');await load()}
  setBusy('')
 }
 return <section className="published-schedules">
  <div className="schedule-heading"><div><span className="eyebrow">{mode==='mine'?'MEUS COMPROMISSOS':'PROGRAMAÇÃO DA EQUIPE'}</span><h2>{mode==='mine'?'Minha escala':'Escala geral'}</h2><p>{mode==='mine'?'Responda às convocações e acompanhe seus compromissos.':'Consulte a equipe e candidate-se às vagas abertas nas funções em que você está habilitado.'}</p></div><button className="secondary-button schedule-refresh" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  {declining&&<section className="panel decline-panel"><div className="schedule-section-title"><XCircle size={19}/><div><strong>Não poderei comparecer</strong><small>A justificativa é opcional. Você pode deixar em branco.</small></div></div><label htmlFor="decline-reason">Justificativa (opcional)</label><textarea id="decline-reason" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={3} placeholder="Se quiser, conte à liderança o motivo..."/><div className="decline-actions"><button className="secondary-button" onClick={()=>{setDeclining(null);setReason('')}}>Voltar</button><button className="primary-button danger-button" disabled={!!busy} onClick={decline}>Confirmar recusa</button></div></section>}
  {loading?<div className="empty-state"><RefreshCw className="spin" size={24}/><strong>Carregando programação...</strong></div>:eventRows.length===0?<div className="empty-state"><CalendarDays size={26}/><strong>{mode==='mine'?'Você não tem convocações futuras':'Não há eventos publicados'}</strong><p>{mode==='mine'?'Quando a liderança publicar uma escala com seu nome, ela aparecerá aqui.':'A programação aparecerá aqui quando houver escalas publicadas.'}</p></div>:
   <div className="published-event-list">{eventRows.map(({event,rows:positionRows})=><article className="published-event-card" key={event.id}><div className="published-event-date"><strong>{new Date(event.starts_at).toLocaleDateString('pt-BR',{day:'2-digit'})}</strong><span>{new Date(event.starts_at).toLocaleDateString('pt-BR',{month:'short'})}</span></div><div className="published-event-content"><div className="published-event-title"><div><h3>{event.title}</h3><p><CalendarCheck size={14}/>{new Date(event.starts_at).toLocaleDateString('pt-BR',{weekday:'long',year:'numeric'})} · <Clock3 size={14}/>{new Date(event.starts_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}–{new Date(event.ends_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</p></div></div><div className="published-position-list">{positionRows.map(row=>{const active=row.assignments.filter(a=>['assigned','confirmed'].includes(a.status));const slots=Array.from({length:row.position.required_slots},(_,i)=>i+1);const vacant=slots.filter(slot=>!active.some(a=>a.slot_number===slot));return <div key={row.position.id}><strong>{row.functionName}</strong><div className="published-people-list">{mode==='mine'?row.assignments.filter(a=>a.volunteer_id===userId).map(a=><div className="published-person" key={a.id}><span><Users size={14}/>{row.functionName}</span><span className={'status-pill '+(a.status==='confirmed'?'status-active':'status-off')}>{label(a.status)}</span>{a.status==='assigned'&&<><button className="secondary-button compact" disabled={!!busy} onClick={()=>confirm(a)}>{busy===a.id?'Salvando...':'Confirmar presença'}</button><button className="secondary-button compact" disabled={!!busy} onClick={()=>{setDeclining(a);setReason('')}}>Não poderei comparecer</button></>}</div>):<>{active.map(a=><div className="published-person" key={a.id}><span><Users size={14}/>{people[a.volunteer_id]??'Servo do Senhor'}</span><span className={'status-pill '+(a.status==='confirmed'?'status-active':'status-off')}>{label(a.status)}</span></div>)}{vacant.map(slot=><div className="published-person vacancy-row" key={slot}><span><UserPlus size={14}/>Vaga aberta · posição {slot}</span>{isVolunteer&&<button className="primary-button compact" disabled={!!busy} onClick={()=>claim(row.position.id,slot)}>{busy===row.position.id+':'+slot?'Enviando...':'Quero servir nesta vaga'}</button>}</div>)}</>}</div></div>})}</div></div></article>)}</div>}
 </section>
}
