import { useCallback, useEffect, useState } from 'react'
import { ArrowLeftRight, Check, Clock3, RefreshCw, Send, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type AssignmentOption={assignment_id:string;event_id:string;event_title:string;starts_at:string;ends_at:string;function_name:string;status:string;volunteer_id:string;volunteer_name?:string}
type SwapRequest={id:string;status:string;created_at:string;requester_id:string;recipient_id:string;requester_name:string;recipient_name:string;requester_event:string;requester_starts_at:string;requester_function:string;recipient_event:string;recipient_starts_at:string;recipient_function:string}
type Data={mine:AssignmentOption[];candidates:AssignmentOption[];requests:SwapRequest[]}
const dateLabel=(value:string)=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'full',timeStyle:'short'}).format(new Date(value))
const statusLabel:Record<string,string>={pending:'Aguardando resposta',accepted:'Troca realizada',rejected:'Recusada',cancelled:'Cancelada',review_required:'Precisa de análise da liderança'}

export default function SwapRequests({userId}:{userId:string}){
 const [data,setData]=useState<Data>({mine:[],candidates:[],requests:[]})
 const [mineId,setMineId]=useState(''),[candidateId,setCandidateId]=useState('')
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data:result,error:e}=await supabase.rpc('get_schedule_swap_data')
  if(e){setError('Não foi possível carregar as solicitações. Confira se as migrações 0016 e 0017 foram executadas: '+e.message)}
  else{
   const parsed=result as Data
   setData({mine:parsed?.mine??[],candidates:parsed?.candidates??[],requests:parsed?.requests??[]})
   setMineId(old=>(parsed?.mine??[]).some((x:AssignmentOption)=>x.assignment_id===old)?old:'')
   setCandidateId(old=>(parsed?.candidates??[]).some((x:AssignmentOption)=>x.assignment_id===old)?old:'')
  }
  setLoading(false)
 },[])
 useEffect(()=>{void load()},[load])
 const incoming=data.requests.filter(r=>r.recipient_id===userId&&r.status==='pending')
 const outgoing=data.requests.filter(r=>r.requester_id===userId)
 const history=data.requests.filter(r=>r.status!=='pending')
 async function createRequest(){
  if(!supabase||!mineId||!candidateId)return
  setBusy('create');setError('');setNotice('')
  const {error:e}=await supabase.rpc('request_schedule_swap',{p_requester_assignment_id:mineId,p_recipient_assignment_id:candidateId})
  if(e)setError('Não foi possível enviar o pedido: '+e.message)
  else{setNotice('Solicitação enviada. O outro Servo receberá um aviso e poderá aceitar ou recusar.');setMineId('');setCandidateId('');await load()}
  setBusy('')
 }
 async function respond(id:string,accept:boolean){
  if(!supabase)return
  setBusy(id);setError('');setNotice('')
  const {error:e}=await supabase.rpc('respond_schedule_swap',{p_request_id:id,p_accept:accept})
  if(e)setError('Não foi possível concluir a resposta: '+e.message)
  else{setNotice(accept?'Troca concluída! As duas escalas foram atualizadas.':'Solicitação recusada. As escalas permaneceram como estavam.');await load()}
  setBusy('')
 }
 const optionLabel=(a:AssignmentOption)=>a.event_title+' · '+a.function_name+' · '+dateLabel(a.starts_at)
 return <section className="published-schedules">
  <div className="schedule-heading"><div><span className="eyebrow">ALTERAÇÕES ENTRE SERVOS</span><h2>Solicitações de troca</h2><p>Peça para trocar uma das suas escalas com outro Servo. A alteração só acontece quando a outra pessoa aceitar.</p></div><button className="secondary-button schedule-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
  {error&&<p className="feedback error">{error}</p>}{notice&&<p className="feedback success">{notice}</p>}
  <section className="panel">
   <div className="schedule-section-title"><Send size={19}/><div><strong>Nova solicitação</strong><small>Escolha uma escala sua e uma escala de outro Servo.</small></div></div>
   {loading?<div className="empty-state"><RefreshCw className="spin" size={22}/>Carregando escalas...</div>:data.mine.length===0?<div className="empty-state"><Clock3 size={23}/><strong>Você não tem escalas futuras disponíveis para troca</strong><p>Quando houver uma escala publicada em seu nome, ela aparecerá aqui.</p></div>:data.candidates.length===0?<div className="empty-state"><strong>Não há outras escalas disponíveis</strong><p>Outro Servo precisa ter uma escala futura publicada para receber sua proposta.</p></div>:<div className="stack-form">
    <label htmlFor="swap-own">Sua escala</label><select id="swap-own" value={mineId} onChange={e=>setMineId(e.target.value)}><option value="">Selecione sua escala</option>{data.mine.map(a=><option key={a.assignment_id} value={a.assignment_id}>{optionLabel(a)}</option>)}</select>
    <label htmlFor="swap-target">Escala do outro Servo</label><select id="swap-target" value={candidateId} onChange={e=>setCandidateId(e.target.value)}><option value="">Selecione a escala desejada</option>{data.candidates.map(a=><option key={a.assignment_id} value={a.assignment_id}>{a.volunteer_name} · {optionLabel(a)}</option>)}</select>
    <p className="form-hint">O sistema verificará as funções habilitadas, conflitos de horário, disponibilidade e limite mensal dos dois Servos antes de concluir a troca.</p>
    <button className="primary-button" disabled={!mineId||!candidateId||!!busy} onClick={()=>void createRequest()}><ArrowLeftRight size={17}/>{busy==='create'?'Enviando...':'Enviar solicitação de troca'}</button>
   </div>}
  </section>
  <section className="panel">
   <div className="schedule-section-title"><Clock3 size={19}/><div><strong>Pedidos recebidos</strong><small>Responda às propostas feitas para você.</small></div></div>
   {incoming.length===0?<div className="empty-state"><strong>Nenhum pedido aguardando resposta</strong><p>Quando alguém propuser uma troca com você, ela aparecerá aqui.</p></div>:<div className="published-event-list">{incoming.map(r=><article className="published-event-card" key={r.id}><div className="published-event-content"><h3>{r.requester_name} propôs uma troca</h3><p><strong>Sua escala:</strong> {r.recipient_event} · {r.recipient_function} · {dateLabel(r.recipient_starts_at)}</p><p><strong>Escala oferecida:</strong> {r.requester_event} · {r.requester_function} · {dateLabel(r.requester_starts_at)}</p><div className="decline-actions"><button className="secondary-button" disabled={!!busy} onClick={()=>void respond(r.id,false)}><X size={16}/> Recusar</button><button className="primary-button" disabled={!!busy} onClick={()=>void respond(r.id,true)}><Check size={16}/>{busy===r.id?'Validando...':'Aceitar e trocar'}</button></div></div></article>)}</div>}
  </section>
  <section className="panel">
   <div className="schedule-section-title"><Clock3 size={19}/><div><strong>Suas solicitações</strong><small>Acompanhe o andamento dos pedidos que você enviou.</small></div></div>
   {outgoing.length===0?<div className="empty-state"><strong>Você ainda não enviou pedidos</strong></div>:<div className="notification-list">{outgoing.map(r=><article className="notification-item" key={r.id}><div className="notification-copy"><strong>{r.recipient_name}</strong><p>Troca de {r.requester_event} ({r.requester_function}) por {r.recipient_event} ({r.recipient_function}).</p><time>{dateLabel(r.created_at)}</time></div><span className={'status-pill '+(r.status==='accepted'?'status-active':'status-off')}>{statusLabel[r.status]??r.status}</span></article>)}</div>}
   {history.length>0&&<p className="form-hint">As solicitações concluídas ou recusadas continuam registradas no histórico.</p>}
  </section>
 </section>
}
