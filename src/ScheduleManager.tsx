import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarPlus, RefreshCw, Users, ClipboardList, Send, Trash2, AlertCircle, CheckCircle2, WandSparkles, Plus, X, Repeat, ShieldCheck, Pencil, UserX } from 'lucide-react'
import { supabase } from './lib/supabase'

type ChurchFunction = { id:string; name:string; active:boolean; display_order:number }
type EventRow = { id:string; title:string; description:string|null; starts_at:string; ends_at:string; status:'draft'|'published'|'cancelled' }
type Position = { id:string; event_id:string; function_id:string; required_slots:number; priority:number }
type Person = { id:string; full_name:string; role:string; active:boolean; max_monthly_assignments?:number; avoid_consecutive_days?:boolean }
type Assignment = { id:string; event_id:string; event_position_id:string; volunteer_id:string; slot_number:number; status:string }
type Availability = { user_id:string; available_date:string; period:string; is_available:boolean }
type RecurringRule = { user_id:string; weekday:number; period:string; is_available:boolean }
type MonthlyRule = { user_id:string; day_pattern:'even'|'odd'; period:string; is_available:boolean }
type RecurrencePattern = { id:string; title:string; start:string; end:string; weekdays:number[] }

const weekdayOptions=[{value:0,label:'Dom'},{value:1,label:'Seg'},{value:2,label:'Ter'},{value:3,label:'Qua'},{value:4,label:'Qui'},{value:5,label:'Sex'},{value:6,label:'Sáb'}]
const dateKey=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
const periodFor=(date:Date)=>{const h=date.getHours();return h<12?'morning':h<18?'afternoon':'evening'}
const dayDistance=(a:string,b:string)=>Math.abs((new Date(a+'T12:00:00').getTime()-new Date(b+'T12:00:00').getTime())/86400000)

export default function ScheduleManager(){
 const [events,setEvents]=useState<EventRow[]>([])
 const [functions,setFunctions]=useState<ChurchFunction[]>([])
 const [people,setPeople]=useState<Person[]>([])
 const [positions,setPositions]=useState<Position[]>([])
 const [assignments,setAssignments]=useState<Assignment[]>([])
 const [selected,setSelected]=useState('')
 const [title,setTitle]=useState('')
 const [fromDate,setFromDate]=useState(dateKey(new Date()))
 const [toDate,setToDate]=useState(dateKey(new Date(Date.now()+30*86400000)))
 const [weekdays,setWeekdays]=useState<number[]>([0])
 const [extraPatterns,setExtraPatterns]=useState<RecurrencePattern[]>([])
 const [extraDates,setExtraDates]=useState<string[]>([])
 const [extraDate,setExtraDate]=useState('')
 const [start,setStart]=useState('19:00')
 const [end,setEnd]=useState('21:00')
 const [description,setDescription]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [functionSlots,setFunctionSlots]=useState<Record<string,number>>({})
 const [newFunctionName,setNewFunctionName]=useState('')
 const [savingFunction,setSavingFunction]=useState(false)

 const loadBase=useCallback(async()=>{
  if(!supabase)return
  setError('')
  const [ev,fn,pr]=await Promise.all([
   supabase.from('events').select('id,title,description,starts_at,ends_at,status').order('starts_at',{ascending:true}),
   supabase.from('church_functions').select('id,name,active,display_order').order('display_order'),
   supabase.from('profiles').select('id,full_name,role,active').eq('active',true).in('role',['leader','volunteer']).order('full_name')
  ])
  if(ev.error){setError('Não foi possível carregar os eventos: '+ev.error.message);return}
  if(fn.error){setError('Não foi possível carregar as funções: '+fn.error.message);return}
  if(pr.error){setError('Não foi possível carregar a equipe: '+pr.error.message);return}
  setEvents((ev.data??[]) as EventRow[])
  setFunctions((fn.data??[]) as ChurchFunction[])
   setFunctionSlots(old=>Object.fromEntries(((fn.data??[]) as ChurchFunction[]).filter(f=>f.active).map(f=>[f.id,old[f.id]??1])))
  setPeople((pr.data??[]) as Person[])
 },[])
 const loadSelected=useCallback(async(eventId:string)=>{
  if(!supabase||!eventId){setPositions([]);setAssignments([]);return}
  const [pos,ass]=await Promise.all([
   supabase.from('event_positions').select('id,event_id,function_id,required_slots,priority').eq('event_id',eventId).order('priority'),
   supabase.from('assignments').select('id,event_id,event_position_id,volunteer_id,slot_number,status').eq('event_id',eventId).order('slot_number')
  ])
  if(pos.error){setError('Falha ao carregar funções do evento: '+pos.error.message);return}
  if(ass.error){setError('Falha ao carregar designações: '+ass.error.message);return}
  setPositions((pos.data??[]) as Position[])
  setAssignments((ass.data??[]) as Assignment[])
 },[])
 useEffect(()=>{loadBase()},[loadBase])
 useEffect(()=>{loadSelected(selected)},[selected,loadSelected])
 const selectedEvent=events.find(e=>e.id===selected)
 const functionMap=useMemo(()=>new Map(functions.map(f=>[f.id,f.name])),[functions])

 function datesForDays(days:number[]){
  const dates:string[]=[]
  if(days.length){
   const cursor=new Date(fromDate+'T12:00:00'),last=new Date(toDate+'T12:00:00')
   while(cursor<=last){if(days.includes(cursor.getDay()))dates.push(dateKey(cursor));cursor.setDate(cursor.getDate()+1)}
  }
  return dates
 }
 function buildEventSpecs(){
  if(!fromDate||!toDate||toDate<fromDate)throw new Error('A data final precisa ser igual ou posterior à inicial.')
  const specs:{date:string;title:string;start:string;end:string}[]=[]
  if(!title.trim()||!start||!end||end<=start)throw new Error('Confira o nome e os horários da primeira programação.')
  const primaryDates=new Set([...datesForDays(weekdays),...extraDates.filter(d=>d>=fromDate&&d<=toDate)])
  for(const date of [...primaryDates].sort())specs.push({date,title:title.trim(),start,end})
  for(const pattern of extraPatterns){
   if(!pattern.title.trim()||!pattern.start||!pattern.end||pattern.end<=pattern.start)throw new Error('Confira o nome e os horários de cada programação adicional.')
   for(const date of datesForDays(pattern.weekdays))specs.push({date,title:pattern.title.trim(),start:pattern.start,end:pattern.end})
  }
  const unique=new Map<string,{date:string;title:string;start:string;end:string}>()
  for(const spec of specs)unique.set([spec.date,spec.title,spec.start,spec.end].join('|'),spec)
  return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start))
 }
 async function generateAssignments(eventRows:EventRow[]){
  if(!supabase||!eventRows.length)return
  const [teamRes,qualRes,availRes,ruleRes,monthlyRes,allEventsRes,allAssignmentsRes]=await Promise.all([
   supabase.from('profiles').select('id,full_name,role,active,max_monthly_assignments,avoid_consecutive_days').eq('active',true).in('role',['leader','volunteer']),
   supabase.from('volunteer_qualifications').select('user_id,function_id,qualified').eq('qualified',true),
   supabase.from('volunteer_availability').select('user_id,available_date,period,is_available'),
   supabase.from('volunteer_recurring_rules').select('user_id,weekday,period,is_available'),
   supabase.from('volunteer_monthly_rules').select('user_id,day_pattern,period,is_available'),
   supabase.from('events').select('id,starts_at,ends_at'),
   supabase.from('assignments').select('event_id,volunteer_id,event_position_id,status').in('status',['assigned','confirmed'])
  ])
  for(const r of [teamRes,qualRes,availRes,ruleRes,monthlyRes,allEventsRes,allAssignmentsRes])if(r.error)throw r.error
  const team=(teamRes.data??[]) as Person[], quals=(qualRes.data??[]) as {user_id:string;function_id:string;qualified:boolean}[], avail=(availRes.data??[]) as Availability[], rules=(ruleRes.data??[]) as RecurringRule[], monthlyRules=(monthlyRes.data??[]) as MonthlyRule[]
  const eventRowsById=new Map<string,{starts_at:string;ends_at:string}>(((allEventsRes.data??[]) as {id:string;starts_at:string;ends_at:string}[]).map(e=>[e.id,{starts_at:e.starts_at,ends_at:e.ends_at}]))
  const eventDates=new Map<string,string>([...eventRowsById.entries()].map(([id,e])=>[id,e.starts_at]))
  const occupied=new Map<string,{starts_at:string;ends_at:string}[]>()
  const monthlyCount=new Map<string,number>(),lastDates=new Map<string,string[]>(),functionCount=new Map<string,number>()
  const {data:historyPositions,error:historyPositionsError}=await supabase.from('event_positions').select('id,function_id')
  if(historyPositionsError)throw historyPositionsError
  const historicalFunctionByPosition=new Map(((historyPositions??[]) as {id:string;function_id:string}[]).map(p=>[p.id,p.function_id]))
  for(const a of (allAssignmentsRes.data??[]) as {event_id:string;volunteer_id:string;event_position_id:string;status:string}[]){
   const d=eventDates.get(a.event_id);const interval=eventRowsById.get(a.event_id);if(!d||!interval)continue
   const intervals=occupied.get(a.volunteer_id)??[];intervals.push(interval);occupied.set(a.volunteer_id,intervals)
   const key=d.slice(0,7),countKey=a.volunteer_id+':'+key
   monthlyCount.set(countKey,(monthlyCount.get(countKey)??0)+1)
   const day=d.slice(0,10),dates=lastDates.get(a.volunteer_id)??[];dates.push(day);lastDates.set(a.volunteer_id,dates)
   const fnId=historicalFunctionByPosition.get(a.event_position_id)
   if(fnId){const fnKey=a.volunteer_id+':'+fnId;functionCount.set(fnKey,(functionCount.get(fnKey)??0)+1)}
  }
  const qualified=new Set(quals.map(q=>q.user_id+':'+q.function_id))
  const newRows: {event_id:string;event_position_id:string;volunteer_id:string;slot_number:number;assigned_by:string|null}[]=[]
  const {data:auth}=await supabase.auth.getUser()
  const ordered=[...eventRows].sort((a,b)=>a.starts_at.localeCompare(b.starts_at))
  for(const ev of ordered){
   const {data:posData,error:posError}=await supabase.from('event_positions').select('id,function_id,required_slots,priority').eq('event_id',ev.id).order('priority')
   if(posError)throw posError
   const {data:existingData,error:existingError}=await supabase.from('assignments').select('event_position_id,slot_number,volunteer_id,status').eq('event_id',ev.id)
   if(existingError)throw existingError
   const existing=(existingData??[]) as {event_position_id:string;slot_number:number;volunteer_id:string;status:string}[]
   const activeExisting=existing.filter(a=>['assigned','confirmed'].includes(a.status))
   const used=new Set(activeExisting.map(a=>a.volunteer_id))
   const date=new Date(ev.starts_at),day=dateKey(date),weekday=date.getDay(),period=periodFor(date),month=day.slice(0,7),dayNumber=Number(day.slice(8,10)),dayPattern=dayNumber%2===0?'even':'odd'
   for(const p of (posData??[]) as {id:string;function_id:string;required_slots:number;priority:number}[]){
    for(let slot=1;slot<=p.required_slots;slot++){
     if(existing.some(a=>a.event_position_id===p.id&&a.slot_number===slot))continue
     const candidates=team.filter(person=>{
      if(used.has(person.id)||!qualified.has(person.id+':'+p.function_id))return false
      if((monthlyCount.get(person.id+':'+month)??0)>=(person.max_monthly_assignments??4))return false
      const busyIntervals=occupied.get(person.id)??[]
      if(busyIntervals.some(x=>new Date(ev.starts_at)<new Date(x.ends_at)&&new Date(ev.ends_at)>new Date(x.starts_at)))return false
      const specific=avail.filter(a=>a.user_id===person.id&&a.available_date===day&&(a.period==='all_day'||a.period===period))
      if(specific.length&&specific.some(a=>!a.is_available))return false
      const recurring=rules.filter(r=>r.user_id===person.id&&r.weekday===weekday&&(r.period==='all_day'||r.period===period))
      if(recurring.length&&recurring.some(r=>!r.is_available))return false
       const monthly=monthlyRules.filter(r=>r.user_id===person.id&&r.day_pattern===dayPattern&&(r.period==='all_day'||r.period===period))
       if(monthly.length&&monthly.some(r=>!r.is_available))return false
       return true
     })
     candidates.sort((a,b)=>{
      const score=(person:Person)=>{
       const count=monthlyCount.get(person.id+':'+month)??0
       const prior=lastDates.get(person.id)??[]
       const consecutive=person.avoid_consecutive_days!==false&&prior.some(d=>dayDistance(d,day)===1)?80:0
       const sameRole=functionCount.get(person.id+':'+p.function_id)??0
       const lastService=prior.length?Math.max(...prior.map(d=>new Date(d+'T12:00:00').getTime())):0
       const daysSinceLast=lastService?Math.max(0,(new Date(day+'T12:00:00').getTime()-lastService)/86400000):999
       const recentService=daysSinceLast<=14?25:0
       return count*100+consecutive+sameRole*45+recentService
      }
      return score(a)-score(b)||((`${ev.id}:${a.id}`).split('').reduce((n,ch)=>((n*31)+ch.charCodeAt(0))>>>0,7)-(`${ev.id}:${b.id}`).split('').reduce((n,ch)=>((n*31)+ch.charCodeAt(0))>>>0,7))
     })
     const chosen=candidates[0]
     if(!chosen)continue
     newRows.push({event_id:ev.id,event_position_id:p.id,volunteer_id:chosen.id,slot_number:slot,assigned_by:auth.user?.id??null})
     used.add(chosen.id)
     const intervals=occupied.get(chosen.id)??[];intervals.push({starts_at:ev.starts_at,ends_at:ev.ends_at});occupied.set(chosen.id,intervals)
     const countKey=chosen.id+':'+month
     monthlyCount.set(countKey,(monthlyCount.get(countKey)??0)+1)
     const dates=lastDates.get(chosen.id)??[];dates.push(day);lastDates.set(chosen.id,dates)
     const roleKey=chosen.id+':'+p.function_id
     functionCount.set(roleKey,(functionCount.get(roleKey)??0)+1)
    }
   }
  }
  if(newRows.length){
   const {error:insertError}=await supabase.from('assignments').insert(newRows)
   if(insertError)throw insertError
  }
  const missing=eventRows.length?await countVacancies(eventRows):0
  return {assigned:newRows.length,missing}
 }
 async function countVacancies(rows:EventRow[]){
  if(!supabase)return 0
  let missing=0
  for(const ev of rows){
   const [{data:pos},{data:ass}]=await Promise.all([
    supabase.from('event_positions').select('id,required_slots').eq('event_id',ev.id),
    supabase.from('assignments').select('event_position_id,status').eq('event_id',ev.id).in('status',['assigned','confirmed'])
   ])
   for(const p of pos??[])missing+=Math.max(0,p.required_slots-(ass??[]).filter(a=>a.event_position_id===p.id).length)
  }
  return missing
 }
 async function createEvent(e:FormEvent){
  e.preventDefault();if(!supabase)return
  if(!title.trim()||!start||!end){setError('Preencha o nome e os horários.');return}
  if(end<=start){setError('O horário de término precisa ser posterior ao início.');return}
  if(!functions.some(f=>(functionSlots[f.id]??0)>0)){setError('Selecione ao menos uma função e a quantidade de vagas.');return}
  let specs:{date:string;title:string;start:string;end:string}[]
  try{specs=buildEventSpecs()}catch(err){setError(err instanceof Error?err.message:'Datas inválidas.');return}
  if(!specs.length){setError('Selecione pelo menos um dia da semana ou uma data avulsa.');return}
  if(specs.length>100){setError('Selecione no máximo 100 eventos por lote.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const {data:auth}=await supabase.auth.getUser()
   const rows=specs.map(s=>({title:s.title,description:description.trim()||null,starts_at:new Date(s.date+'T'+s.start+':00').toISOString(),ends_at:new Date(s.date+'T'+s.end+':00').toISOString(),created_by:auth.user?.id??null}))
   const {data:created,error:e1}=await supabase.from('events').insert(rows).select('id,title,description,starts_at,ends_at,status')
   if(e1)throw e1
   const selectedFunctions=functions.filter(f=>f.active&&(functionSlots[f.id]??0)>0)
    const allPositions=(created??[]).flatMap(ev=>selectedFunctions.map(f=>({event_id:ev.id,function_id:f.id,required_slots:functionSlots[f.id]??1,priority:f.display_order||100})))
   if(allPositions.length){const {error:e2}=await supabase.from('event_positions').insert(allPositions);if(e2)throw e2}
   const generated=await generateAssignments((created??[]) as EventRow[])
   setTitle('');setDescription('');setExtraDates([]);setExtraPatterns([]);setNotice(`${specs.length} evento(s) criado(s); ${generated?.assigned??0} pessoa(s) escalada(s) automaticamente. ${generated?.missing??0} vaga(s) continuam abertas.`)
   await loadBase();if(created?.[0])setSelected(created[0].id)
  }catch(err){setError(err instanceof Error?err.message:'Não foi possível criar e escalar os eventos.')}
  finally{setBusy(false)}
 }
 async function generateSelected(){
  if(!selectedEvent||!supabase)return
  setBusy(true);setError('');setNotice('')
  try{const result=await generateAssignments([selectedEvent]);setNotice(`Distribuição concluída: ${result?.assigned??0} nova(s) designação(ões), ${result?.missing??0} vaga(s) ainda aberta(s).`);await loadSelected(selected)}
  catch(err){setError(err instanceof Error?err.message:'Falha ao gerar a escala.')}
  finally{setBusy(false)}
 }
 async function updateSlots(position:Position,value:number){
  if(!supabase)return
  const qty=Math.max(0,Math.min(30,value))
  setPositions(old=>old.map(p=>p.id===position.id?{...p,required_slots:qty}:p))
  const {error:e}=await supabase.from('event_positions').update({required_slots:qty}).eq('id',position.id)
  if(e){setError('Não foi possível salvar a quantidade de vagas: '+e.message);await loadSelected(selected)}
 }

 async function createFunction(e:FormEvent){
  e.preventDefault();if(!supabase)return
  const name=newFunctionName.trim().replace(/\s+/g,' ')
  if(name.length<2||name.length>60){setError('O nome da função deve ter entre 2 e 60 caracteres.');return}
  if(functions.some(f=>f.name.trim().toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'))){setError('Já existe uma função com esse nome.');return}
  setSavingFunction(true);setError('');setNotice('')
  const nextOrder=Math.max(0,...functions.map(f=>f.display_order||0))+1
  const {error:insertError}=await supabase.from('church_functions').insert({name,description:null,active:true,display_order:nextOrder})
  if(insertError)setError('Não foi possível cadastrar a função: '+insertError.message)
  else{setNewFunctionName('');setNotice('Função cadastrada. Defina a qualificação no cadastro ou edição de cada Servo do Senhor.');await loadBase()}
  setSavingFunction(false)
 }
 async function renameFunction(fn:ChurchFunction){
  if(!supabase)return
  if(['torre','câmera 1','câmera 3'].includes(fn.name.trim().toLocaleLowerCase('pt-BR'))){setError('As três funções padrão mantêm seus nomes oficiais. Crie uma função personalizada para outro posto.');return}
  const name=prompt('Novo nome da função:',fn.name)?.trim().replace(/\s+/g,' ')
  if(!name||name===fn.name)return
  if(name.length<2||name.length>60){setError('O nome deve ter entre 2 e 60 caracteres.');return}
  if(functions.some(f=>f.id!==fn.id&&f.name.trim().toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR'))){setError('Já existe uma função com esse nome.');return}
  setSavingFunction(true);setError('')
  const {error:e}=await supabase.from('church_functions').update({name}).eq('id',fn.id)
  if(e)setError('Não foi possível renomear: '+e.message)
  else{setNotice('Nome da função atualizado.');await loadBase()}
  setSavingFunction(false)
 }
 async function toggleFunction(fn:ChurchFunction){
  if(!supabase)return
  if(['torre','câmera 1','câmera 3'].includes(fn.name.trim().toLocaleLowerCase('pt-BR'))){setError('As três funções padrão permanecem disponíveis. Desative somente funções personalizadas.');return}
  const next=!fn.active
  if(!confirm(next?('Reativar a função '+fn.name+'?'):('Desativar '+fn.name+'? Ela deixará de aparecer em novos eventos e qualificações, mas o histórico será preservado.')))return
  setSavingFunction(true);setError('')
  const {error:e}=await supabase.from('church_functions').update({active:next}).eq('id',fn.id)
  if(e)setError('Não foi possível alterar a função: '+e.message)
  else{setNotice(next?'Função reativada.':'Função desativada; o histórico foi preservado.');await loadBase()}
  setSavingFunction(false)
 }

 async function deleteFunction(fn:ChurchFunction){
  if(!supabase)return
  if(['torre','câmera 1','câmera 3'].includes(fn.name.trim().toLocaleLowerCase('pt-BR'))){
   setError('As três funções padrão não podem ser excluídas.');return
  }
  if(!confirm('Excluir permanentemente a função "'+fn.name+'"? Essa ação não poderá ser desfeita.'))return
  setSavingFunction(true);setError('');setNotice('')
  const {count,error:checkError}=await supabase.from('event_positions').select('id',{count:'exact',head:true}).eq('function_id',fn.id)
  if(checkError){setError('Não foi possível verificar o histórico da função: '+checkError.message);setSavingFunction(false);return}
  if((count??0)>0){
   setError('Essa função já foi usada em uma escala ou evento. Ela não pode ser excluída para preservar o histórico. Ela ficará oculta da lista de funções ativas.')
   const {error:deactivateError}=await supabase.from('church_functions').update({active:false}).eq('id',fn.id)
   if(deactivateError)setError('Não foi possível ocultar a função: '+deactivateError.message)
   else await loadBase()
   setSavingFunction(false);return
  }
  const {error:deleteError}=await supabase.from('church_functions').delete().eq('id',fn.id)
  if(deleteError)setError('Não foi possível excluir a função: '+deleteError.message)
  else{setNotice('Função excluída permanentemente.');await loadBase()}
  setSavingFunction(false)
 }

 async function publish(){
  if(!supabase||!selectedEvent)return
  const missing=positions.reduce((n,p)=>n+Math.max(0,p.required_slots-assignments.filter(a=>a.event_position_id===p.id).length),0)
  if(missing>0&&!confirm(`Ainda existem ${missing} vaga(s) sem preencher. Deseja publicar mesmo assim?`))return
  setBusy(true);setError('')
  const {error:e}=await supabase.from('events').update({status:'published',published_at:new Date().toISOString()}).eq('id',selected)
  if(e)setError('Não foi possível publicar: '+e.message)
  else{setNotice('Escala publicada. Os usuários poderão consultar o evento.');await loadBase()}
  setBusy(false)
 }
 async function deleteEvent(){
  if(!supabase||!selectedEvent||!confirm('Excluir este evento e todas as designações vinculadas?'))return
  setBusy(true);const {error:e}=await supabase.from('events').delete().eq('id',selected)
  if(e)setError('Não foi possível excluir: '+e.message)
  else{setNotice('Evento excluído.');setSelected('');await loadBase()}
  setBusy(false)
 }

 return <section className="schedule-page">
  <div className="schedule-heading"><div><span className="eyebrow">ORGANIZAÇÃO DA EQUIPE</span><h2>Organização das escalas</h2><p>Cadastre os cultos; o sistema distribui os Servos do Senhor conforme qualificações e disponibilidade.</p></div><button className="secondary-button schedule-refresh" onClick={loadBase}><RefreshCw size={15}/> Atualizar</button></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  <div className="schedule-layout">
   <section className="panel schedule-create"><div className="schedule-section-title"><CalendarPlus size={19}/><div><strong>Programar eventos</strong><small>Recorrentes e datas avulsas em lote</small></div></div>
    <form className="schedule-form" onSubmit={createEvent}>
     <label>Nome do evento</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: Culto" required/>
     <label>Descrição (opcional)</label><textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Informações para a equipe"/>
     <div className="schedule-two"><div><label>De</label><input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)} required/></div><div><label>Até</label><input type="date" value={toDate} onChange={e=>setToDate(e.target.value)} required/></div></div>
     <div className="weekday-picker"><strong><Repeat size={15}/> Repetir em</strong><div>{weekdayOptions.map(d=><label key={d.value} className={weekdays.includes(d.value)?'weekday-on':''}><input type="checkbox" checked={weekdays.includes(d.value)} onChange={e=>setWeekdays(old=>e.target.checked?[...old,d.value].sort():old.filter(v=>v!==d.value))}/>{d.label}</label>)}</div></div>
     {extraPatterns.map(pattern=><div className="recurrence-extra" key={pattern.id}><div className="recurrence-extra-head"><strong>Outra programação recorrente</strong><button type="button" onClick={()=>setExtraPatterns(old=>old.filter(p=>p.id!==pattern.id))}><X size={14}/> Remover</button></div><label>Nome do evento</label><input value={pattern.title} onChange={e=>setExtraPatterns(old=>old.map(p=>p.id===pattern.id?{...p,title:e.target.value}:p))} placeholder="Ex.: Culto de quarta-feira"/><div className="weekday-picker"><strong>Dias da semana</strong><div>{weekdayOptions.map(d=><label key={d.value} className={pattern.weekdays.includes(d.value)?'weekday-on':''}><input type="checkbox" checked={pattern.weekdays.includes(d.value)} onChange={e=>setExtraPatterns(old=>old.map(p=>p.id===pattern.id?{...p,weekdays:e.target.checked?[...p.weekdays,d.value].sort():p.weekdays.filter(v=>v!==d.value)}:p))}/>{d.label}</label>)}</div></div><div className="schedule-two"><div><label>Início</label><input type="time" value={pattern.start} onChange={e=>setExtraPatterns(old=>old.map(p=>p.id===pattern.id?{...p,start:e.target.value}:p))}/></div><div><label>Término</label><input type="time" value={pattern.end} onChange={e=>setExtraPatterns(old=>old.map(p=>p.id===pattern.id?{...p,end:e.target.value}:p))}/></div></div></div>)}
     <button type="button" className="secondary-button add-recurrence" onClick={()=>setExtraPatterns(old=>[...old,{id:String(Date.now()),title:'',start:'19:00',end:'21:00',weekdays:[3]}])}><Plus size={15}/> Adicionar outra recorrência</button>
     <div className="extra-dates"><label>Adicionar datas específicas (opcional)</label><div><input type="date" value={extraDate} min={fromDate} max={toDate} onChange={e=>setExtraDate(e.target.value)}/><button type="button" className="secondary-button" disabled={!extraDate||extraDates.includes(extraDate)} onClick={()=>{setExtraDates(old=>[...old,extraDate].sort());setExtraDate('')}}><Plus size={15}/> Data</button></div>{extraDates.length>0&&<div className="extra-date-chips">{extraDates.map(d=><span key={d}>{new Date(d+'T12:00:00').toLocaleDateString('pt-BR')}<button type="button" onClick={()=>setExtraDates(old=>old.filter(x=>x!==d))}><X size={12}/></button></span>)}</div>}</div>
     <div className="schedule-two"><div><label>Início</label><input type="time" value={start} onChange={e=>setStart(e.target.value)} required/></div><div><label>Término</label><input type="time" value={end} onChange={e=>setEnd(e.target.value)} required/></div></div>
     <div className="schedule-function-box"><strong>Quais funções este evento precisa?</strong><p>Marque somente as posições necessárias e informe quantas pessoas serão escaladas em cada uma.</p><div className="function-choice-grid">{functions.filter(f=>f.active).map(f=><label className="function-choice" key={f.id}><input type="checkbox" checked={(functionSlots[f.id]??0)>0} onChange={e=>setFunctionSlots(old=>({...old,[f.id]:e.target.checked?Math.max(1,old[f.id]??1):0}))}/><span>{f.name}</span><input aria-label={"Quantidade de vagas para "+f.name} type="number" min="1" max="30" disabled={(functionSlots[f.id]??0)===0} value={Math.max(1,functionSlots[f.id]??1)} onChange={e=>setFunctionSlots(old=>({...old,[f.id]:Math.max(1,Math.min(30,Number(e.target.value)||1))}))}/></label>)}</div></div>
     <button className="primary-button" disabled={busy}>{busy?'Gerando eventos e escala...':'Criar eventos e gerar escala automaticamente'}</button>
    </form>
    
   </section>
   <section className="panel schedule-events"><div className="schedule-section-title"><ClipboardList size={19}/><div><strong>Eventos cadastrados</strong><small>{events.length} evento(s) no sistema</small></div></div>
    {events.length===0?<div className="empty-state"><CalendarPlus size={25}/><strong>Nenhum evento cadastrado</strong><p>Crie o primeiro evento para começar a montar a escala.</p></div>:<div className="event-list">{events.map(ev=><button key={ev.id} className={'event-item '+(selected===ev.id?'selected':'')} onClick={()=>setSelected(ev.id)}><span className="event-date">{new Date(ev.starts_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})}</span><span className="event-info"><strong>{ev.title}</strong><small>{new Date(ev.starts_at).toLocaleString('pt-BR',{weekday:'short',hour:'2-digit',minute:'2-digit'})} · {ev.status==='published'?'Publicado':ev.status==='draft'?'Rascunho':'Cancelado'}</small></span></button>)}</div>}
   </section>
  </div>
  <section className="panel qualification-panel function-management-panel">
   <div className="schedule-section-title"><ShieldCheck size={19}/><div><strong>Funções da equipe</strong><small>Crie qualquer função necessária; não existe limite fixo de câmeras ou postos.</small></div></div>
   <form className="function-create-row" onSubmit={createFunction}><input value={newFunctionName} onChange={e=>setNewFunctionName(e.target.value)} placeholder="Ex.: Câmera 4, Áudio, Projeção..." maxLength={60} required/><button className="primary-button compact" disabled={savingFunction||!newFunctionName.trim()}><Plus size={15}/> Adicionar função</button></form>
   <div className="function-admin-list">{functions.filter(f=>f.active&&f.name.trim().toLocaleLowerCase('pt-BR')!=='câmera 2').slice().sort((a,b)=>a.display_order-b.display_order||a.name.localeCompare(b.name)).map(fn=><div className="function-admin-item" key={fn.id}><span><strong>{fn.name}</strong><small>Disponível para novas escalas</small></span><div className="user-actions"><button type="button" title="Renomear função" disabled={savingFunction} onClick={()=>renameFunction(fn)}><Pencil size={15}/></button><button type="button" title="Desativar função" disabled={savingFunction} onClick={()=>toggleFunction(fn)}><UserX size={15}/></button><button type="button" title="Excluir permanentemente" disabled={savingFunction} onClick={()=>deleteFunction(fn)}><Trash2 size={15}/></button></div></div>)}</div>
  </section>

  {selectedEvent&&<section className="panel event-detail"><div className="event-detail-head"><div><span className="eyebrow">REVISÃO DA ESCALA</span><h3>{selectedEvent.title}</h3><p>{new Date(selectedEvent.starts_at).toLocaleString('pt-BR',{dateStyle:'full',timeStyle:'short'})} até {new Date(selectedEvent.ends_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</p></div><div className="event-detail-actions"><span className={'status-pill '+(selectedEvent.status==='published'?'status-active':'status-off')}>{selectedEvent.status==='published'?'Publicado':'Rascunho'}</span><button className="secondary-button compact" onClick={generateSelected} disabled={busy||selectedEvent.status==='published'}><WandSparkles size={15}/> Gerar/recompor</button><button className="primary-button compact" onClick={publish} disabled={busy||selectedEvent.status==='published'}><Send size={15}/> Publicar</button><button className="user-actions button-delete" onClick={deleteEvent} disabled={busy}><Trash2 size={15}/></button></div></div>
   <div className="position-list"><div className="position-list-head"><strong>Distribuição automática</strong><small>O sistema considera qualificação, indisponibilidade, conflito no mesmo evento e equilíbrio mensal. Vagas sem candidato elegível permanecem abertas.</small></div>
    {positions.map(p=>{const peopleForPosition=assignments.filter(a=>a.event_position_id===p.id);return <div className="position-card" key={p.id}><div className="position-head"><strong>{functionMap.get(p.function_id)||'Função'}</strong><label>Vagas <input type="number" min="0" max="30" value={p.required_slots} disabled={selectedEvent.status==='published'} onChange={e=>updateSlots(p,Number(e.target.value))}/></label></div>{Array.from({length:p.required_slots},(_,i)=>i+1).map(slot=>{const assigned=peopleForPosition.find(a=>a.slot_number===slot);const person=people.find(x=>x.id===assigned?.volunteer_id);return <div className="assignment-row" key={slot}><span>Vaga {slot}</span><strong className={assigned?'assigned-name':'vacant-name'}>{person?.full_name??(assigned?'Designação registrada':'Vaga em aberto')}</strong></div>})}</div>})}
    {positions.length===0&&<div className="empty-state"><Users size={22}/><strong>Este evento ainda não tem funções</strong><p>Cadastre funções e crie novamente os eventos para aplicar a configuração.</p></div>}
   </div>
  </section>}
 </section>
}
