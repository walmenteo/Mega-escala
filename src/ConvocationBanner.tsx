import { useEffect, useState } from 'react'
import { CalendarCheck, ChevronRight } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props={userId:string;onOpen:()=>void}
export default function ConvocationBanner({userId,onOpen}:Props){
 const [months,setMonths]=useState<{key:string;label:string;count:number}[]>([])
 useEffect(()=>{
  let alive=true
  async function load(){
   if(!supabase)return
   const {data:events,error}=await supabase.from('events').select('id,starts_at').eq('status','published').gte('starts_at',new Date().toISOString()).order('starts_at')
   if(error||!events?.length){if(alive)setMonths([]);return}
   const {data:assignments}=await supabase.from('assignments').select('event_id').eq('volunteer_id',userId).in('event_id',events.map(e=>e.id)).in('status',['assigned','confirmed'])
   if(!alive)return
   const map=new Map<string,{key:string;label:string;count:number}>()
   for(const a of assignments??[]){
    const event=events.find(e=>e.id===a.event_id);if(!event)continue
    const d=new Date(event.starts_at),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')
    const label=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(d)
    const current=map.get(key)??{key,label,count:0};current.count++;map.set(key,current)
   }
   setMonths([...map.values()].sort((a,b)=>a.key.localeCompare(b.key)))
  }
  load()
  return()=>{alive=false}
 },[userId])
 if(!months.length)return null
 return <section className="convocation-banner">
  <div className="convocation-symbol"><CalendarCheck size={23}/></div>
  <div className="convocation-copy"><strong>Você foi escalado!</strong><p>{months.map(m=><span key={m.key}>{m.count} compromisso(s) em {m.label}</span>)}</p><small>Confira os dias e responda à sua convocação.</small></div>
  <button onClick={onOpen}>Ver minha escala <ChevronRight size={17}/></button>
 </section>
}
