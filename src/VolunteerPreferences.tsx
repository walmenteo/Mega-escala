import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Save, ShieldCheck, Plus, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react'
import { supabase } from './lib/supabase'

type Props={userId:string;fullName:string}
type Rule={weekday:number;period:string;is_available:boolean}
type Block={id:string;available_date:string;period:string;is_available:boolean;notes:string|null}
const days=[{value:0,label:'Domingo'},{value:1,label:'Segunda-feira'},{value:2,label:'Terça-feira'},{value:3,label:'Quarta-feira'},{value:4,label:'Quinta-feira'},{value:5,label:'Sexta-feira'},{value:6,label:'Sábado'}]
const periods=[{value:'all_day',label:'Dia inteiro'},{value:'morning',label:'Manhã'},{value:'afternoon',label:'Tarde'},{value:'evening',label:'Noite'}]

export default function VolunteerPreferences({userId,fullName}:Props){
 const [rules,setRules]=useState<Rule[]>([])
 const [blocks,setBlocks]=useState<Block[]>([])
 const [maxMonthly,setMaxMonthly]=useState(4)
 const [avoidConsecutive,setAvoidConsecutive]=useState(true)
 const [date,setDate]=useState('')
 const [period,setPeriod]=useState('all_day')
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')

 const load=useCallback(async()=>{
  if(!supabase)return
  const [r,a,p]=await Promise.all([
   supabase.from('volunteer_recurring_rules').select('weekday,period,is_available').eq('user_id',userId).eq('period','all_day'),
   supabase.from('volunteer_availability').select('id,available_date,period,is_available,notes').eq('user_id',userId).eq('is_available',false).order('available_date'),
   supabase.from('profiles').select('max_monthly_assignments,avoid_consecutive_days').eq('id',userId).single()
  ])
  if(r.error||a.error||p.error){setError('Não foi possível carregar suas preferências. Verifique se a migração 0004 foi executada.');return}
  setRules((r.data??[]) as Rule[])
  setBlocks((a.data??[]) as Block[])
  setMaxMonthly(p.data.max_monthly_assignments??4)
  setAvoidConsecutive(p.data.avoid_consecutive_days??true)
 },[userId])
 useEffect(()=>{load()},[load])

 async function toggleDay(weekday:number,unavailable:boolean){
  if(!supabase)return
  const previous=rules
  setRules(old=>unavailable?[...old.filter(r=>r.weekday!==weekday),{weekday,period:'all_day',is_available:false}]:old.filter(r=>r.weekday!==weekday))
  const result=unavailable
   ?await supabase.from('volunteer_recurring_rules').upsert({user_id:userId,weekday,period:'all_day',is_available:false},{onConflict:'user_id,weekday,period'})
   :await supabase.from('volunteer_recurring_rules').delete().eq('user_id',userId).eq('weekday',weekday).eq('period','all_day')
  if(result.error){setRules(previous);setError('Não foi possível salvar a disponibilidade semanal: '+result.error.message)}
 }
 async function saveLimits(){
  if(!supabase)return
  setBusy(true);setError('');setNotice('')
  const {error:e}=await supabase.from('profiles').update({max_monthly_assignments:maxMonthly,avoid_consecutive_days:avoidConsecutive}).eq('id',userId)
  if(e)setError('Não foi possível salvar os limites: '+e.message)
  else setNotice('Preferências de escala salvas.')
  setBusy(false)
 }
 async function addBlock(){
  if(!supabase||!date)return
  setBusy(true);setError('')
  const {data,error:e}=await supabase.from('volunteer_availability').upsert({user_id:userId,available_date:date,period,is_available:false,notes:'Indisponibilidade informada pelo Servo do Senhor'},{onConflict:'user_id,available_date,period'}).select('id,available_date,period,is_available,notes').single()
  if(e)setError('Não foi possível registrar a indisponibilidade: '+e.message)
  else{setBlocks(old=>[...old.filter(b=>!(b.available_date===date&&b.period===period)),data as Block].sort((a,b)=>a.available_date.localeCompare(b.available_date)));setDate('');setNotice('Indisponibilidade registrada.')}
  setBusy(false)
 }
 async function removeBlock(block:Block){
  if(!supabase)return
  const {error:e}=await supabase.from('volunteer_availability').delete().eq('id',block.id)
  if(e)setError('Não foi possível remover: '+e.message)
  else setBlocks(old=>old.filter(b=>b.id!==block.id))
 }

 return <section className="panel volunteer-preferences">
  <div className="schedule-section-title"><ShieldCheck size={19}/><div><strong>Meu perfil e disponibilidade</strong><small>Preferências de escala de {fullName}</small></div></div>
  {error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
  <div className="preference-section"><h3><CalendarDays size={17}/> Disponibilidade semanal</h3><p>Marque os dias em que você normalmente não pode servir. Se não marcar, o sistema considera o dia disponível, respeitando os bloqueios específicos.</p><div className="weekly-availability">{days.map(day=><label key={day.value}><input type="checkbox" checked={rules.some(r=>r.weekday===day.value&&!r.is_available)} onChange={e=>toggleDay(day.value,e.target.checked)}/><span>{day.label}</span><small>Indisponível</small></label>)}</div></div>
  <div className="preference-section"><h3>Indisponibilidade em datas específicas</h3><p>Cadastre férias, viagens, compromissos ou dias em que não poderá participar.</p><div className="availability-add"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/><select value={period} onChange={e=>setPeriod(e.target.value)}>{periods.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select><button className="secondary-button" onClick={addBlock} disabled={!date||busy}><Plus size={15}/> Adicionar</button></div>{blocks.length===0?<p className="preference-empty">Nenhuma indisponibilidade específica cadastrada.</p>:<div className="availability-list">{blocks.map(block=><div key={block.id}><span>{new Date(block.available_date+'T12:00:00').toLocaleDateString('pt-BR')} · {periods.find(p=>p.value===block.period)?.label??block.period}</span><button onClick={()=>removeBlock(block)} aria-label="Remover indisponibilidade"><Trash2 size={15}/></button></div>)}</div>}</div>
  <div className="preference-section"><h3>Limites e equilíbrio</h3><p>O sistema distribui as escalas de forma equilibrada, sem ultrapassar seu limite mensal.</p><div className="preference-limits"><label>Máximo de escalas por mês<select value={maxMonthly} onChange={e=>setMaxMonthly(Number(e.target.value))}>{Array.from({length:12},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} {n===1?'escala':'escalas'}</option>)}</select></label><label className="toggle-preference"><input type="checkbox" checked={avoidConsecutive} onChange={e=>setAvoidConsecutive(e.target.checked)}/> Evitar escalas em dias consecutivos</label></div><button className="primary-button" onClick={saveLimits} disabled={busy}><Save size={16}/>{busy?'Salvando...':'Salvar preferências'}</button></div>
 </section>
}
