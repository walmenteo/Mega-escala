import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, CalendarCheck, RefreshCw, Users, Clock3, AlertCircle, CheckCircle2 } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props={userId:string;mode:'mine'|'general'}
type EventRow={id:string;title:string;description:string|null;starts_at:string;ends_at:string}
type Position={id:string;event_id:string;function_id:string}
type Assignment={id:string;event_id:string;event_position_id:string;volunteer_id:string;slot_number:number;status:string;confirmed_at:string|null}
type Person={id:string;full_name:string}
type ChurchFunction={id:string;name:string}
type DisplayPerson={name:string;status:string;assignmentId:string}
type DisplayRow={event:EventRow;functionName:string;people:DisplayPerson[]}

const statusLabel=(status:string)=>status==='confirmed'?'Presença confirmada':status==='cannot_attend'?'Não poderá comparecer':status==='pending_resolution'?'Aguardando resolução':'Aguardando confirmação'

export default function PublishedSchedules({userId,mode}:Props){
 const [rows,setRows]=useState<DisplayRow[]>([])
 const [loading,setLoading]=useState(true)
 const [busyId,setBusyId]=useState('')
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const now=new Date().toISOString()
  const {data:eventData,error:eventError}=await supabase.from('events')
   .select('id,title,description,starts_at,ends_at')
   .eq('status','published').gte('starts_at',now).order('starts_at')
  if(eventError){setError('Não foi possível carregar os eventos publicados: '+eventError.message);setLoading(false);return}
  const events=(eventData??[]) as EventRow[]
  if(!events.length){setRows([]);setLoading(false);return}
  const eventIds=events.map(e=>e.id)
  const [positionResult,assignmentResult,functionResult]=await Promise.all([
   supabase.from('event_positions').select('id,event_id,function_id').in('event_id',eventIds),
   mode==='mine'
    ?supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status,confirmed_at').in('event_id',eventIds).eq('volunteer_id',userId)
    :supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status,confirmed_at').in('event_id',eventIds),
   supabase.from('church_functions').select('id,name')
  ])
  if(positionResult.error||assignmentResult.error||functionResult.error){
   setError('Não foi possível carregar os detalhes da escala: '+(positionResult.error||assignmentResult.error||functionResult.error)?.message)
   setLoading(false);return
  }
  const positions=(positionResult.data??[]) as Position[]
  const assignments=(assignmentResult.data??[]) as Assignment[]
  const functionMap=new Map(((functionResult.data??[]) as ChurchFunction[]).map(f=>[f.id,f.name]))
  const volunteerIds=[...new Set(assignments.map(a=>a.volunteer_id))]
  const {data:peopleData,error:peopleError}=volunteerIds.length
   ?await supabase.from('profiles').select('id,full_name').in('id',volunteerIds)
   :{data:[],error:null}
  if(peopleError){setError('Não foi possível identificar os integrantes da escala: '+peopleError.message);setLoading(false);return}
  const peopleMap=new Map(((peopleData??[]) as Person[]).map(p=>[p.id,p.full_name]))
  const eventMap=new Map(events.map(e=>[e.id,e]))
  const positionMap=new Map(positions.map(p=>[p.id,p]))
  const grouped=new Map<string,DisplayRow>()
  if(mode==='general'){
   for(const p of positions){
    const event=eventMap.get(p.event_id)
    if(event)grouped.set(event.id+':'+p.id,{event,functionName:functionMap.get(p.function_id)??'Função',people:[]})
   }
  }
  for(const a of assignments){
   const p=positionMap.get(a.event_position_id),event=eventMap.get(a.event_id)
   if(!p||!event)continue
   const key=event.id+':'+p.id
   const current=grouped.get(key)??{event,functionName:functionMap.get(p.function_id)??'Função',people:[]}
   current.people.push({name:peopleMap.get(a.volunteer_id)??'Integrante',status:a.status,assignmentId:a.id})
   grouped.set(key,current)
  }
  setRows([...grouped.values()].sort((a,b)=>a.event.starts_at.localeCompare(b.event.starts_at)||a.functionName.localeCompare(b.functionName)))
  setLoading(false)
 },[mode,userId])
 useEffect(()=>{load()},[load])
 const grouped=useMemo(()=>{
  const map=new Map<string,DisplayRow[]>()
  for(const row of rows){const list=map.get(row.event.id)??[];list.push(row);map.set(row.event.id,list)}
  return [...map.values()]
 },[rows])
 const events=grouped.map(group=>group[0].event)
 async function confirmAttendance(assignmentId:string){
  if(!supabase||!userId)return
  setBusyId(assignmentId);setError('');setNotice('')
  const {data,error:saveError}=await supabase.from('assignments')
   .update({status:'confirmed',confirmed_at:new Date().toISOString()})
   .eq('id',assignmentId).eq('volunteer_id',userId).eq('status','assigned')
   .select('id').maybeSingle()
  if(saveError){setError('Não foi possível confirmar sua presença: '+saveError.message)}
  else if(!data){setError('Esta confirmação não foi registrada. Atualize a escala e tente novamente.')}
  else{setNotice('Presença confirmada! A liderança já poderá visualizar sua confirmação.');await load()}
  setBusyId('')
 }
 return <section className="published-schedules">
  <div className="schedule-heading"><div><span className="eyebrow">{mode==='mine'?'MEUS COMPROMISSOS':'PROGRAMAÇÃO DA EQUIPE'}</span><h2>{mode==='mine'?'Minha escala':'Escala geral'}</h2><p>{mode==='mine'?'Confira seus compromissos e confirme sua presença.':'Confira os próximos eventos e o status de confirmação da equipe.'}</p></div><button className="secondary-button schedule-refresh" onClick={load} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}
  {notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  {loading?<div className="empty-state"><RefreshCw className="spin" size={24}/><strong>Carregando programação...</strong></div>
   :events.length===0?<div className="empty-state"><CalendarDays size={26}/><strong>{mode==='mine'?'Você ainda não tem compromissos publicados':'Não há eventos publicados pela liderança'}</strong><p>{mode==='mine'?'Quando a liderança publicar uma escala com seu nome, ela aparecerá aqui.':'Assim que uma escala for publicada, a programação aparecerá aqui.'}</p></div>
   :<div className="published-event-list">{grouped.map(group=>{const event=group[0].event;return <article className="published-event-card" key={event.id}><div className="published-event-date"><strong>{new Date(event.starts_at).toLocaleDateString('pt-BR',{day:'2-digit'})}</strong><span>{new Date(event.starts_at).toLocaleDateString('pt-BR',{month:'short'})}</span></div><div className="published-event-content"><div className="published-event-title"><div><h3>{event.title}</h3><p><CalendarCheck size={14}/>{new Date(event.starts_at).toLocaleDateString('pt-BR',{weekday:'long',year:'numeric'})} · <Clock3 size={14}/>{new Date(event.starts_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}–{new Date(event.ends_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</p></div></div><div className="published-position-list">{group.map((item,i)=><div key={i}><strong>{item.functionName}</strong><div className="published-people-list">{item.people.length?item.people.map(person=><div className="published-person" key={person.assignmentId}><span><Users size={14}/>{person.name}</span><span className={'status-pill '+(person.status==='confirmed'?'status-active':'status-off')}>{statusLabel(person.status)}</span>{mode==='mine'&&person.status==='assigned'&&<button className="secondary-button compact" disabled={busyId===person.assignmentId} onClick={()=>confirmAttendance(person.assignmentId)}>{busyId===person.assignmentId?'Salvando...':'Confirmar presença'}</button>}</div>):<span><Users size={14}/>Vaga em aberto</span>}</div></div>)}</div></div></article>})}</div>}
 </section>
}
