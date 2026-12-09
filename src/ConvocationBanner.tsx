import { useEffect, useState } from 'react'
import { CalendarCheck, ChevronRight, Clock3 } from 'lucide-react'
import { supabase } from './lib/supabase'
import './ConvocationBanner.css'

type Props={userId:string;onOpen:()=>void}
type Reminder={id:string;title:string;starts_at:string;functions:string[]}
export default function ConvocationBanner({userId,onOpen}:Props){
 const [months,setMonths]=useState<{key:string;label:string;count:number}[]>([])
 const [reminders,setReminders]=useState<Reminder[]>([])
 useEffect(()=>{
  let alive=true
  async function load(){
   if(!supabase)return
   const now=new Date()
   const {data:events,error}=await supabase.from('events').select('id,title,starts_at').eq('status','published').gte('starts_at',now.toISOString()).order('starts_at')
   if(error||!events?.length){if(alive){setMonths([]);setReminders([])}return}
   const {data:assignments,error:assignmentError}=await supabase.from('assignments').select('event_id,event_position_id').eq('volunteer_id',userId).in('event_id',events.map(e=>e.id)).in('status',['assigned','confirmed'])
   if(!alive)return
   if(assignmentError){setMonths([]);setReminders([]);return}
   const map=new Map<string,{key:string;label:string;count:number}>()
   for(const a of assignments??[]){
    const event=events.find(e=>e.id===a.event_id);if(!event)continue
    const d=new Date(event.starts_at),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')
    const label=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(d)
    const current=map.get(key)??{key,label,count:0};current.count++;map.set(key,current)
   }
   const positionIds=[...new Set((assignments??[]).map(a=>a.event_position_id))]
   let positionFunctions:{id:string;function_id:string}[]=[]
   let functionNames=new Map<string,string>()
   if(positionIds.length){
    const {data:positions}=await supabase.from('event_positions').select('id,function_id').in('id',positionIds)
    positionFunctions=(positions??[]) as {id:string;function_id:string}[]
    const functionIds=[...new Set(positionFunctions.map(p=>p.function_id))]
    if(functionIds.length){
     const {data:functions}=await supabase.from('church_functions').select('id,name').in('id',functionIds)
     functionNames=new Map((functions??[]).map(f=>[f.id,f.name]))
    }
   }
   const positionMap=new Map(positionFunctions.map(p=>[p.id,functionNames.get(p.function_id)??'Função']))
   const deadline=now.getTime()+24*60*60*1000
   const reminderMap=new Map<string,Reminder>()
   for(const a of assignments??[]){
    const event=events.find(e=>e.id===a.event_id);if(!event)continue
    const start=new Date(event.starts_at),time=start.getTime()
    if(time<=now.getTime()||time>deadline)continue
    const item:Reminder=reminderMap.get(event.id)??{id:event.id,title:event.title,starts_at:event.starts_at,functions:[]}
    const name=positionMap.get(a.event_position_id)??'Função'
    if(!item.functions.includes(name))item.functions.push(name)
    reminderMap.set(event.id,item)
   }
   setMonths([...map.values()].sort((a,b)=>a.key.localeCompare(b.key)))
   setReminders([...reminderMap.values()].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)))
  }
  void load()
  const refresh=window.setInterval(()=>void load(),60000)
  const onFocus=()=>void load()
  window.addEventListener('focus',onFocus)
  return()=>{alive=false;window.clearInterval(refresh);window.removeEventListener('focus',onFocus)}
 },[userId])
 if(!months.length&&!reminders.length)return null
 return <>
  {reminders.length>0&&<section className="upcoming-reminder"><div className="upcoming-reminder-icon"><Clock3 size={21}/></div><div className="upcoming-reminder-content"><strong>Você tem escala nas próximas 24 horas</strong><p>Confira os compromissos que estão chegando:</p>{reminders.map(item=><div className="upcoming-reminder-event" key={item.id}><b>{item.title}</b><span>{new Date(item.starts_at).toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long'})} · {new Date(item.starts_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</span><small>{item.functions.join(' · ')}</small></div>)}</div><button onClick={onOpen}>Ver minha escala <ChevronRight size={17}/></button></section>}
  {months.length>0&&<section className="convocation-banner">
   <div className="convocation-symbol"><CalendarCheck size={23}/></div>
   <div className="convocation-copy"><strong>Você foi escalado!</strong><p>{months.map(m=><span key={m.key}>{m.count} compromisso(s) em {m.label}</span>)}</p><small>Confira os dias e responda à sua convocação.</small></div>
   <button onClick={onOpen}>Ver minha escala <ChevronRight size={17}/></button>
  </section>}
 </>
}
