import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarPlus, RefreshCw, Save, Users, ClipboardList, Send, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { supabase } from './lib/supabase'

type ChurchFunction = { id:string; name:string; active:boolean; display_order:number }
type EventRow = { id:string; title:string; description:string|null; starts_at:string; ends_at:string; status:'draft'|'published'|'cancelled' }
type Position = { id:string; event_id:string; function_id:string; required_slots:number; priority:number }
type Person = { id:string; full_name:string; role:string; active:boolean }
type Assignment = { id:string; event_id:string; event_position_id:string; volunteer_id:string; slot_number:number; status:string }

export default function ScheduleManager(){
 const [events,setEvents]=useState<EventRow[]>([])
 const [functions,setFunctions]=useState<ChurchFunction[]>([])
 const [people,setPeople]=useState<Person[]>([])
 const [positions,setPositions]=useState<Position[]>([])
 const [assignments,setAssignments]=useState<Assignment[]>([])
 const [selected,setSelected]=useState('')
 const [title,setTitle]=useState('')
 const [date,setDate]=useState('')
 const [start,setStart]=useState('19:00')
 const [end,setEnd]=useState('21:00')
 const [description,setDescription]=useState('')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const [newFunction,setNewFunction]=useState('')

 const loadBase=useCallback(async()=>{
  if(!supabase)return
  setError('')
  const [ev,fn,pr]=await Promise.all([
   supabase.from('events').select('id,title,description,starts_at,ends_at,status').order('starts_at',{ascending:true}),
   supabase.from('church_functions').select('id,name,active,display_order').eq('active',true).order('display_order'),
   supabase.from('profiles').select('id,full_name,role,active').eq('active',true).order('full_name')
  ])
  if(ev.error){setError('Não foi possível carregar os eventos: '+ev.error.message);return}
  if(fn.error){setError('Não foi possível carregar as funções: '+fn.error.message);return}
  if(pr.error){setError('Não foi possível carregar a equipe: '+pr.error.message);return}
  setEvents((ev.data??[]) as EventRow[])
  setFunctions((fn.data??[]) as ChurchFunction[])
  setPeople(((pr.data??[]) as Person[]).filter(p=>p.role==='volunteer'))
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
 const personMap=useMemo(()=>new Map(people.map(p=>[p.id,p.full_name])),[people])
 const functionMap=useMemo(()=>new Map(functions.map(f=>[f.id,f.name])),[functions])

 async function createEvent(e:FormEvent){
  e.preventDefault();if(!supabase)return
  if(!title.trim()||!date||!start||!end){setError('Preencha nome, data e horários.');return}
  const begins=new Date(date+'T'+start+':00'),finishes=new Date(date+'T'+end+':00')
  if(Number.isNaN(begins.getTime())||Number.isNaN(finishes.getTime())||finishes<=begins){setError('O horário de término precisa ser posterior ao início.');return}
  setBusy(true);setError('');setNotice('')
  try{
   const {data:auth}=await supabase.auth.getUser()
   const {data,error:e1}=await supabase.from('events').insert({title:title.trim(),description:description.trim()||null,starts_at:begins.toISOString(),ends_at:finishes.toISOString(),created_by:auth.user?.id??null}).select('id').single()
   if(e1)throw e1
   if(functions.length){
    const defaults=functions.map(f=>({event_id:data.id,function_id:f.id,required_slots:1,priority:f.display_order||100}))
    const {error:e2}=await supabase.from('event_positions').insert(defaults)
    if(e2)throw e2
   }
   setTitle('');setDescription('');setNotice('Evento criado e salvo no Supabase. Configure as vagas e distribua a equipe.')
   await loadBase();setSelected(data.id)
  }catch(err){setError(err instanceof Error?err.message:'Não foi possível criar o evento.')}
  finally{setBusy(false)}
 }
 async function updateSlots(position:Position,value:number){
  if(!supabase)return
  const qty=Math.max(0,Math.min(30,value))
  setPositions(old=>old.map(p=>p.id===position.id?{...p,required_slots:qty}:p))
  const {error:e}=await supabase.from('event_positions').update({required_slots:qty}).eq('id',position.id)
  if(e){setError('Não foi possível salvar a quantidade de vagas: '+e.message);await loadSelected(selected)}
 }
 async function addFunction(e:FormEvent){
  e.preventDefault();if(!supabase||!newFunction.trim())return
  setBusy(true);setError('')
  const {error:e}=await supabase.from('church_functions').insert({name:newFunction.trim(),display_order:functions.length+1})
  if(e)setError('Não foi possível cadastrar a função: '+e.message)
  else{setNewFunction('');setNotice('Função adicionada e salva.');await loadBase()}
  setBusy(false)
 }
 async function assign(position:Position,slot:number,volunteerId:string){
  if(!supabase)return
  const existing=assignments.find(a=>a.event_position_id===position.id&&a.slot_number===slot)
  setBusy(true);setError('');setNotice('')
  let result
  if(existing&&volunteerId){result=await supabase.from('assignments').update({volunteer_id:volunteerId,assigned_by:(await supabase.auth.getUser()).data.user?.id}).eq('id',existing.id)}
  else if(existing&&!volunteerId){result=await supabase.from('assignments').delete().eq('id',existing.id)}
  else if(volunteerId){result=await supabase.from('assignments').insert({event_id:position.event_id,event_position_id:position.id,volunteer_id:volunteerId,slot_number:slot,assigned_by:(await supabase.auth.getUser()).data.user?.id})}
  if(result?.error){setError(result.error.message.includes('assignments_event_id_volunteer_id_key')?'Essa pessoa já está escalada neste evento.': 'Não foi possível salvar a designação: '+result.error.message)}
  else setNotice('Escala atualizada e salva no Supabase.')
  await loadSelected(selected);setBusy(false)
 }
 async function publish(){
  if(!supabase||!selectedEvent)return
  const missing=positions.reduce((n,p)=>n+Math.max(0,p.required_slots-assignments.filter(a=>a.event_position_id===p.id).length),0)
  if(missing>0&&!confirm('Ainda existem '+missing+' vaga(s) sem preencher. Deseja publicar mesmo assim?'))return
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
  <div className="schedule-heading"><div><span className="eyebrow">ORGANIZAÇÃO DA EQUIPE</span><h2>Organização das escalas</h2><p>Cadastre os cultos e distribua os Servos do Senhor por função.</p></div><button className="secondary-button schedule-refresh" onClick={loadBase}><RefreshCw size={15}/> Atualizar</button></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  <div className="schedule-layout">
   <section className="panel schedule-create"><div className="schedule-section-title"><CalendarPlus size={19}/><div><strong>Novo evento</strong><small>Qualquer dia e horário</small></div></div>
    <form className="schedule-form" onSubmit={createEvent}><label>Nome do evento</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex.: Culto de domingo à noite" required/><label>Descrição (opcional)</label><textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="Informações para a equipe"/><div className="schedule-two"><div><label>Data</label><input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></div><div><label>Início</label><input type="time" value={start} onChange={e=>setStart(e.target.value)} required/></div></div><label>Horário de término</label><input type="time" value={end} onChange={e=>setEnd(e.target.value)} required/><button className="primary-button" disabled={busy}>{busy?'Salvando...':'Criar evento'}</button></form>
    <div className="schedule-function-box"><strong>Funções disponíveis</strong><p>As funções são reutilizadas nos eventos. Cada evento recebe uma vaga inicial por função.</p><form onSubmit={addFunction}><input value={newFunction} onChange={e=>setNewFunction(e.target.value)} placeholder="Nova função (ex.: Som)" required/><button className="secondary-button" disabled={busy}>Adicionar</button></form><div className="function-chips">{functions.map(f=><span key={f.id}>{f.name}</span>)}</div></div>
   </section>
   <section className="panel schedule-events"><div className="schedule-section-title"><ClipboardList size={19}/><div><strong>Eventos cadastrados</strong><small>{events.length} evento(s) no sistema</small></div></div>
    {events.length===0?<div className="empty-state"><CalendarPlus size={25}/><strong>Nenhum evento cadastrado</strong><p>Crie o primeiro evento para começar a montar a escala.</p></div>:<div className="event-list">{events.map(ev=><button key={ev.id} className={'event-item '+(selected===ev.id?'selected':'')} onClick={()=>setSelected(ev.id)}><span className="event-date">{new Date(ev.starts_at).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'})}</span><span className="event-info"><strong>{ev.title}</strong><small>{new Date(ev.starts_at).toLocaleString('pt-BR',{weekday:'short',hour:'2-digit',minute:'2-digit'})} · {ev.status==='published'?'Publicado':ev.status==='draft'?'Rascunho':'Cancelado'}</small></span></button>)}</div>}
   </section>
  </div>
  {selectedEvent&&<section className="panel event-detail"><div className="event-detail-head"><div><span className="eyebrow">MONTAGEM DA ESCALA</span><h3>{selectedEvent.title}</h3><p>{new Date(selectedEvent.starts_at).toLocaleString('pt-BR',{dateStyle:'full',timeStyle:'short'})} até {new Date(selectedEvent.ends_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</p></div><div className="event-detail-actions"><span className={'status-pill '+(selectedEvent.status==='published'?'status-active':'status-off')}>{selectedEvent.status==='published'?'Publicado':'Rascunho'}</span><button className="primary-button compact" onClick={publish} disabled={busy||selectedEvent.status==='published'}><Send size={15}/> Publicar</button><button className="user-actions button-delete" onClick={deleteEvent} disabled={busy}><Trash2 size={15}/></button></div></div>
   <div className="position-list"><div className="position-list-head"><strong>Funções e vagas</strong><small>Escolha quem ocupará cada vaga. Uma pessoa não pode ocupar duas vagas no mesmo evento.</small></div>
    {positions.map(p=><div className="position-card" key={p.id}><div className="position-head"><strong>{functionMap.get(p.function_id)||'Função'}</strong><label>Vagas <input type="number" min="0" max="30" value={p.required_slots} onChange={e=>updateSlots(p,Number(e.target.value))}/></label></div>
      {Array.from({length:p.required_slots},(_,i)=>i+1).map(slot=>{const assigned=assignments.find(a=>a.event_position_id===p.id&&a.slot_number===slot);return <div className="assignment-row" key={slot}><span>Vaga {slot}</span><select value={assigned?.volunteer_id??''} onChange={e=>assign(p,slot,e.target.value)} disabled={busy}><option value="">Selecionar Servo do Senhor...</option>{people.map(person=><option key={person.id} value={person.id}>{person.full_name}</option>)}</select></div>})}
    </div>)}
    {positions.length===0&&<div className="empty-state"><Users size={22}/><strong>Este evento ainda não tem funções</strong><p>Cadastre funções no painel ao lado e atualize o evento, ou adicione funções em breve.</p></div>}
   </div>
  </section>}
 </section>
}
