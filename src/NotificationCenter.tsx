import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, CheckCheck, LoaderCircle, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'
type Props={userId:string;isLeader:boolean}
type Notice={id:string;type:string;title:string;message:string;read_at:string|null;created_at:string}
export default function NotificationCenter({userId}:Props){
 const [items,setItems]=useState<Notice[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const {data,error:e}=await supabase.from('notifications').select('id,type,title,message,read_at,created_at').eq('recipient_id',userId).order('created_at',{ascending:false}).limit(100)
  if(e)setError('Não foi possível carregar os avisos: '+e.message);else setItems((data??[]) as Notice[])
  setLoading(false)
 },[userId])
 useEffect(()=>{load()},[load])
 async function markRead(id:string){
  if(!supabase)return
  const {error:e}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('recipient_id',userId).is('read_at',null)
  if(e)setError('Não foi possível atualizar o aviso: '+e.message);else setItems(old=>old.map(x=>x.id===id?{...x,read_at:new Date().toISOString()}:x))
 }
 async function markAll(){
  if(!supabase)return
  const {error:e}=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('recipient_id',userId).is('read_at',null)
  if(e)setError('Não foi possível atualizar os avisos: '+e.message);else setItems(old=>old.map(x=>({...x,read_at:x.read_at??new Date().toISOString()})))
 }
 const unread=items.filter(x=>!x.read_at).length
 return <section className="panel notification-inbox"><div className="panel-heading"><div><span className="eyebrow">AVISOS DA SUA ESCALA</span><h2>Notificações</h2><p>{unread?unread+' aviso(s) aguardando sua leitura':'Você está em dia com seus avisos.'}</p></div><div className="notification-tools"><button className="icon-button" onClick={load} title="Atualizar"><RefreshCw size={17}/></button>{unread>0&&<button className="secondary-button compact" onClick={markAll}><CheckCheck size={15}/> Marcar todas como lidas</button>}</div></div>
 {error&&<p className="feedback error">{error}</p>}{loading?<div className="empty-state"><LoaderCircle className="spin" size={22}/><p>Carregando avisos...</p></div>:items.length===0?<div className="empty-state"><Bell size={25}/><strong>Nenhum aviso por enquanto</strong><p>Convocações, substituições e atualizações importantes aparecerão aqui.</p></div>:<div className="notification-list">{items.map(x=><article className={'notification-item '+(!x.read_at?'unread':'')} key={x.id}><div className="notification-icon"><Bell size={18}/></div><div className="notification-copy"><div className="notification-title-row"><strong>{x.title}</strong>{!x.read_at&&<span className="notification-new">Novo</span>}</div><p>{x.message}</p><time>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(x.created_at))}</time></div>{!x.read_at&&<button className="notification-read-button" onClick={()=>markRead(x.id)}><Check size={17}/>Lida</button>}</article>)}</div>}
 </section>
}
