import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Bell, Check, CheckCheck, LoaderCircle, MessageSquare, RefreshCw, Send } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props={userId:string;isLeader:boolean}
type Recipient={id:string;full_name:string;role:string}
type Notice={id:string;type:string;title:string;message:string;read_at:string|null;created_at:string}

export default function NotificationCenter({userId,isLeader}:Props){
 const [items,setItems]=useState<Notice[]>([])
 const [recipients,setRecipients]=useState<Recipient[]>([])
 const [recipientId,setRecipientId]=useState('')
 const [title,setTitle]=useState('')
 const [message,setMessage]=useState('')
 const [loading,setLoading]=useState(true)
 const [sending,setSending]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [noticeResult,peopleResult]=await Promise.all([
   supabase.from('notifications').select('id,type,title,message,read_at,created_at').eq('recipient_id',userId).order('created_at',{ascending:false}).limit(100),
   isLeader?supabase.from('profiles').select('id,full_name,role').eq('active',true).neq('role','system_admin').order('full_name'):Promise.resolve({data:[],error:null} as any)
  ])
  if(noticeResult.error)setError('Não foi possível carregar suas notificações: '+noticeResult.error.message)
  else setItems((noticeResult.data??[]) as Notice[])
  if(peopleResult.error)setError('Não foi possível carregar a lista de destinatários: '+peopleResult.error.message)
  else setRecipients((peopleResult.data??[]) as Recipient[])
  setLoading(false)
 },[userId,isLeader])

 useEffect(()=>{load()},[load])

 async function send(e:FormEvent){
  e.preventDefault()
  if(!supabase||!recipientId)return
  if(title.trim().length<3||message.trim().length<3){setError('Preencha o título e a mensagem.');return}
  setSending(true);setError('');setNotice('')
  const {error:e2}=await supabase.from('notifications').insert({recipient_id:recipientId,type:'direct_message',title:title.trim(),message:message.trim()})
  if(e2)setError('Não foi possível enviar a notificação: '+e2.message)
  else{const person=recipients.find(p=>p.id===recipientId);setNotice('Notificação enviada para '+(person?.full_name??'o destinatário')+'.');setTitle('');setMessage('')}
  setSending(false)
 }

 async function markRead(id:string){
  if(!supabase)return
  const {error:e}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',userId).is('read_at',null)
  if(e){setError('Não foi possível marcar como lida: '+e.message);return}
  setItems(old=>old.map(item=>item.id===id?{...item,read_at:new Date().toISOString()}:item))
 }

 async function markAllRead(){
  if(!supabase)return
  const {error:e}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',userId).is('read_at',null)
  if(e){setError('Não foi possível atualizar as notificações: '+e.message);return}
  setItems(old=>old.map(item=>({...item,read_at:item.read_at??new Date().toISOString()})))
 }

 const unread=items.filter(item=>!item.read_at).length
 return <div className="notification-layout">
  {isLeader&&<section className="panel notification-compose">
   <div className="panel-heading"><div><span className="eyebrow">COMUNICAÇÃO DIRECIONADA</span><h2>Enviar aviso individual</h2><p>A mensagem será entregue somente à pessoa selecionada.</p></div><MessageSquare size={22}/></div>
   <form className="notification-form" onSubmit={send}>
    <label htmlFor="notice-recipient">Destinatário</label>
    <select id="notice-recipient" value={recipientId} onChange={e=>setRecipientId(e.target.value)} required>
     <option value="">Selecione uma pessoa</option>
     {recipients.map(person=><option key={person.id} value={person.id}>{person.full_name} · {person.role==='leader'?'Líder':'Servo do Senhor'}</option>)}
    </select>
    <label htmlFor="notice-title">Título</label><input id="notice-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="Ex.: Ajuste na escala de domingo" required/>
    <label htmlFor="notice-message">Mensagem</label><textarea id="notice-message" value={message} onChange={e=>setMessage(e.target.value)} maxLength={1200} rows={4} placeholder="Escreva o aviso que essa pessoa precisa receber..." required/>
    {error&&<p className="feedback error">{error}</p>}{notice&&<p className="feedback success">{notice}</p>}
    <button className="primary-button" disabled={sending||!recipientId||!title.trim()||!message.trim()}>{sending?<LoaderCircle className="spin" size={17}/>:<Send size={17}/>} Enviar notificação</button>
   </form>
  </section>}
  <section className="panel notification-inbox">
   <div className="panel-heading"><div><span className="eyebrow">CENTRAL DE AVISOS</span><h2>Minhas notificações</h2><p>{unread?unread+' aviso(s) não lido(s)':'Você está em dia com seus avisos.'}</p></div><div className="notification-tools"><button className="icon-button" onClick={load} title="Atualizar"><RefreshCw size={17}/></button>{unread>0&&<button className="secondary-button compact" onClick={markAllRead}><CheckCheck size={15}/> Marcar todas como lidas</button>}</div></div>
   {loading?<div className="empty-state"><LoaderCircle className="spin" size={22}/><p>Carregando notificações...</p></div>:items.length===0?<div className="empty-state"><Bell size={25}/><strong>Nenhum aviso por enquanto</strong><p>Quando alguém enviar uma notificação direcionada, ela aparecerá aqui.</p></div>:
    <div className="notification-list">{items.map(item=><article className={'notification-item '+(!item.read_at?'unread':'')} key={item.id}><div className="notification-icon"><Bell size={18}/></div><div className="notification-copy"><div className="notification-title-row"><strong>{item.title}</strong>{!item.read_at&&<span className="notification-new">Novo</span>}</div><p>{item.message}</p><time>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(item.created_at))}</time></div>{!item.read_at&&<button className="notification-read-button" onClick={()=>markRead(item.id)} title="Marcar como lida"><Check size={17}/><span>Lida</span></button>}</article>)}</div>}
  </section>
 </div>
}
