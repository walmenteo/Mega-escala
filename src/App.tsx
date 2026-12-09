import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Bell, CalendarCheck, CalendarDays, ChevronDown, Church, Cog, Home, LoaderCircle, LockKeyhole, LogOut, Menu, Settings, ShieldCheck, Users, UserRound, AlertCircle, ArrowRightLeft, Star, Plus, RotateCcw, UserX, Trash2, CheckCircle2, Pencil, BarChart3, ImagePlus, Upload } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import ScheduleManager from './ScheduleManager'
import VolunteerPreferences from './VolunteerPreferences'
import PublishedSchedules from './PublishedSchedules'
import NotificationCenter from './NotificationCenter'
import ConvocationBanner from './ConvocationBanner'
import ReportsDashboard from './ReportsDashboard'
import HistoryAudit from './HistoryAudit'
import SwapRequests from './SwapRequests'

type Profile = { id:string; full_name:string; username:string|null; role:'system_admin'|'leader'|'volunteer'; active:boolean; must_change_password:boolean }
type NavItem = { label:string; icon:typeof Home }
const volunteerNav:NavItem[]=[{label:'Painel principal',icon:Home},{label:'Minha escala',icon:CalendarCheck},{label:'Escala geral',icon:CalendarDays},{label:'Solicitações',icon:ArrowRightLeft},{label:'Notificações',icon:Bell},{label:'Meu perfil',icon:UserRound}]

export default function App(){
 const [session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile|null>(null),[users,setUsers]=useState<Profile[]>([])
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('')
 const [showBootstrap,setShowBootstrap]=useState(false),[bootstrapSecret,setBootstrapSecret]=useState('')
 const [newPassword,setNewPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState('')
 const [activePage,setActivePage]=useState('Painel principal'),[settingsOpen,setSettingsOpen]=useState(false),[mobileNavOpen,setMobileNavOpen]=useState(false)
 const [showCreate,setShowCreate]=useState(false),[newName,setNewName]=useState(''),[newUsername,setNewUsername]=useState(''),[newRole,setNewRole]=useState<'leader'|'volunteer'>('volunteer')
 const [availableFunctions,setAvailableFunctions]=useState<{id:string;name:string}[]>([]),[newQualifications,setNewQualifications]=useState<string[]>([])
 const [resetAdminPassword,setResetAdminPassword]=useState(''),[resetConfirmation,setResetConfirmation]=useState('')
 const [editingUser,setEditingUser]=useState<Profile|null>(null),[editName,setEditName]=useState(''),[editQualifications,setEditQualifications]=useState<string[]>([])
  const [churchLogoUrl,setChurchLogoUrl]=useState(''),[logoBusy,setLogoBusy]=useState(false),[logoMessage,setLogoMessage]=useState('')

 useEffect(()=>{if(!supabase){setLoading(false);return}let alive=true
  supabase.auth.getSession().then(({data})=>{if(alive){setSession(data.session);setLoading(false)}})
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{if(alive){setSession(next);if(!next){setProfile(null);setUsers([])}}})
  return()=>{alive=false;subscription.unsubscribe()}
 },[])
 useEffect(()=>{if(!supabase)return;let alive=true;supabase.from('church_settings').select('logo_url').eq('id',1).maybeSingle().then(({data})=>{if(alive&&data?.logo_url)setChurchLogoUrl(data.logo_url)});return()=>{alive=false}},[])
 useEffect(()=>{if(!churchLogoUrl||!supabase)return
  const version=churchLogoUrl.includes('?')?churchLogoUrl.slice(churchLogoUrl.indexOf('?')):''
  const iconBase=supabase.storage.from('church-branding').getPublicUrl('pwa-icon-192.png').data.publicUrl
  const appleBase=supabase.storage.from('church-branding').getPublicUrl('pwa-icon-180.png').data.publicUrl
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]').forEach(link=>{link.href=iconBase+version})
  document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]').forEach(link=>{link.href=appleBase+version})
 },[churchLogoUrl])
 const loadProfile=useCallback(async()=>{if(!supabase||!session?.user)return
  const {data,error:e}=await supabase.from('profiles').select('id,full_name,username,role,active,must_change_password').eq('id',session.user.id).single()
  if(e){setError('Não foi possível localizar seu perfil. Verifique a migração 0002 e o cadastro.');return}
  setProfile(data as Profile);setError('')
 },[session])
 useEffect(()=>{loadProfile()},[loadProfile])
 const loadUsers=useCallback(async()=>{if(!supabase||!profile||!['leader','system_admin'].includes(profile.role))return
  const [userResult,functionResult]=await Promise.all([
   supabase.from('profiles').select('id,full_name,username,role,active,must_change_password').order('full_name'),
   supabase.from('church_functions').select('id,name').eq('active',true).order('display_order')
  ])
  if(userResult.error){setError('Não foi possível carregar os usuários.');return}
  if(functionResult.error){setError('Não foi possível carregar as funções da equipe: '+functionResult.error.message);return}
  setUsers((userResult.data??[]) as Profile[]);setAvailableFunctions((functionResult.data??[]) as {id:string;name:string}[])
 },[profile])
 useEffect(()=>{loadUsers()},[loadUsers])
 async function uploadChurchLogo(file:File){
  if(!supabase||profile?.role!=='leader')return
  const allowed=['image/png','image/jpeg','image/webp','image/svg+xml']
  if(!allowed.includes(file.type)){setLogoMessage('Use uma imagem PNG, JPG, WEBP ou SVG.');return}
  if(file.size>15*1024*1024){setLogoMessage('A imagem precisa ter no máximo 15 MB.');return}
  setLogoBusy(true);setLogoMessage('')
  try{
   const bitmap=await createImageBitmap(file)
   const sourceCanvas=document.createElement('canvas');sourceCanvas.width=bitmap.width;sourceCanvas.height=bitmap.height
   const sourceContext=sourceCanvas.getContext('2d',{willReadFrequently:true})
   if(!sourceContext)throw new Error('Não foi possível preparar a imagem do logotipo.')
   sourceContext.drawImage(bitmap,0,0)
   const pixels=sourceContext.getImageData(0,0,bitmap.width,bitmap.height).data
   let minX=bitmap.width,minY=bitmap.height,maxX=-1,maxY=-1
   for(let y=0;y<bitmap.height;y++)for(let x=0;x<bitmap.width;x++){
    if(pixels[(y*bitmap.width+x)*4+3]>8){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
   }
   if(maxX<minX||maxY<minY)throw new Error('A imagem enviada está totalmente transparente.')
   const cropWidth=maxX-minX+1,cropHeight=maxY-minY+1
   const iconFiles:[number,string][]=[[192,'pwa-icon-192.png'],[512,'pwa-icon-512.png'],[180,'pwa-icon-180.png']]
   for(const [size,path] of iconFiles){
    const canvas=document.createElement('canvas');canvas.width=size;canvas.height=size
    const context=canvas.getContext('2d')
    if(!context)throw new Error('Não foi possível preparar os ícones do aplicativo.')
    const scale=Math.min(size*0.96/cropWidth,size*0.96/cropHeight)
    const width=cropWidth*scale,height=cropHeight*scale
    context.drawImage(sourceCanvas,minX,minY,cropWidth,cropHeight,(size-width)/2,(size-height)/2,width,height)
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(new Error('Falha ao gerar um ícone PNG.')),'image/png'))
    const {error:iconError}=await supabase.storage.from('church-branding').upload(path,blob,{upsert:true,contentType:'image/png',cacheControl:'60'})
    if(iconError)throw iconError
   }
   bitmap.close()
   const {error:uploadError}=await supabase.storage.from('church-branding').upload('church-logo',file,{upsert:true,contentType:file.type,cacheControl:'60'})
   if(uploadError)throw uploadError
   const publicUrl=supabase.storage.from('church-branding').getPublicUrl('church-logo').data.publicUrl
   const versionedUrl=publicUrl+'?v='+Date.now()
   const {error:saveError}=await supabase.from('church_settings').upsert({id:1,logo_url:versionedUrl,updated_at:new Date().toISOString(),updated_by:profile.id},{onConflict:'id'})
   if(saveError)throw saveError
   setChurchLogoUrl(versionedUrl);setLogoMessage('Logotipo atualizado. Os ícones do Mega Escala também foram preparados para instalação.')
  }catch(err){setLogoMessage(err instanceof Error?err.message:'Não foi possível enviar o logotipo.')}
  finally{setLogoBusy(false)}
 }
 async function invokeAdmin(payload:Record<string,unknown>,headers?:Record<string,string>){
  if(!supabase)throw new Error('Supabase não configurado.')
  const {data,error:e}=await supabase.functions.invoke('account-admin',{body:payload,headers})
  if(e){
   let detail=e.message
   const context=(e as {context?:Response}).context
   if(context){
    try{
     const responseBody=await context.clone().json() as {error?:string;message?:string}
     detail=responseBody.error||responseBody.message||detail
    }catch{
     try{const responseText=await context.clone().text();if(responseText.trim())detail=responseText}catch{}
    }
   }
   throw new Error(detail)
  }
  if(data?.error)throw new Error(data.error)
  return data
 }
 async function login(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setError('');const {error:e2}=await supabase.auth.signInWithPassword({email:`${username.trim().toLowerCase()}@megaescala.app`,password});if(e2)setError('Usuário ou senha incorretos.');setBusy(false)}
 async function bootstrap(e:FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{await invokeAdmin({action:'bootstrap'},{'x-bootstrap-secret':bootstrapSecret});setNotice('Administrador inicial criado. Entre com o usuário admin e a senha temporária configurada no Supabase.');setShowBootstrap(false);setBootstrapSecret('')}catch(e){setError(e instanceof Error?e.message:'Falha no provisionamento.')}finally{setBusy(false)}}
 async function changePassword(e:FormEvent){e.preventDefault();if(newPassword.length<10){setError('Use pelo menos 10 caracteres na nova senha.');return}if(newPassword!==confirmPassword){setError('As senhas não conferem.');return}setBusy(true);setError('');try{await invokeAdmin({action:'complete_password_change',new_password:newPassword});await loadProfile();setNewPassword('');setConfirmPassword('');setNotice('Senha atualizada com sucesso.')}catch(e){setError(e instanceof Error?e.message:'Não foi possível alterar a senha.')}finally{setBusy(false)}}
 async function logout(){if(supabase)await supabase.auth.signOut();setPassword('');setSettingsOpen(false)}
 async function createUser(e:FormEvent){e.preventDefault();setBusy(true);setError('');setNotice('');try{const created=await invokeAdmin({action:'create_user',username:newUsername,full_name:newName,role:newRole}) as {user_id?:string};if(newQualifications.length&&created.user_id){const rows=newQualifications.map(functionId=>({user_id:created.user_id,function_id:functionId,qualified:true}));const {error:qualificationError}=await supabase!.from('volunteer_qualifications').upsert(rows,{onConflict:'user_id,function_id'});if(qualificationError)throw new Error('Usuário criado, mas não foi possível salvar as competências: '+qualificationError.message)}setNotice(`Usuário ${newUsername} criado com senha temporária e competências cadastradas. Ele deverá trocá-la no primeiro acesso.`);setNewName('');setNewUsername('');setNewRole('volunteer');setNewQualifications([]);setShowCreate(false);await loadUsers()}catch(e){setError(e instanceof Error?e.message:'Falha ao cadastrar usuário.')}finally{setBusy(false)}}
 async function openEditUser(u:Profile){if(!supabase)return;setError('');setNotice('');setEditingUser(u);setEditName(u.full_name);const {data,error:e}=await supabase.from('volunteer_qualifications').select('function_id').eq('user_id',u.id).eq('qualified',true);if(e){setError('Não foi possível carregar as funções da pessoa: '+e.message);setEditingUser(null);return}setEditQualifications((data??[]).map(x=>x.function_id))}
 async function saveUserEdits(e:FormEvent){e.preventDefault();if(!supabase||!editingUser)return;if(editName.trim().length<3){setError('Informe um nome com pelo menos 3 caracteres.');return}setBusy(true);setError('');setNotice('');try{await invokeAdmin({action:'update_user_profile',user_id:editingUser.id,full_name:editName.trim()});const rows=editQualifications.map(functionId=>({user_id:editingUser.id,function_id:functionId,qualified:true}));const {error:deleteError}=await supabase.from('volunteer_qualifications').delete().eq('user_id',editingUser.id);if(deleteError)throw deleteError;if(rows.length){const {error:upsertError}=await supabase.from('volunteer_qualifications').upsert(rows,{onConflict:'user_id,function_id'});if(upsertError)throw upsertError}setNotice('Cadastro e funções habilitadas atualizados. O histórico de escalas foi preservado.');setEditingUser(null);await loadUsers()}catch(err){setError(err instanceof Error?err.message:'Não foi possível atualizar o cadastro.')}finally{setBusy(false)}}
 async function userAction(action:'reset_password'|'set_active'|'delete_user',u:Profile){if(action==='delete_user'&&!confirm(`Excluir definitivamente ${u.full_name}? Esta ação não pode ser desfeita.`))return;if(action==='reset_password'&&!confirm(`Redefinir a senha de ${u.full_name}? Ele deverá criar uma nova senha ao entrar.`))return;setBusy(true);setError('');setNotice('');try{await invokeAdmin({action,user_id:u.id,...(action==='set_active'?{active:!u.active}:{})});setNotice(action==='reset_password'?'Senha redefinida. A pessoa deverá trocá-la no próximo acesso.':action==='delete_user'?'Usuário excluído.':u.active?'Usuário desativado.':'Usuário ativado.');await loadUsers()}catch(e){setError(e instanceof Error?e.message:'Operação não concluída.')}finally{setBusy(false)}}

 async function resetTestEnvironment(e:FormEvent){
  e.preventDefault()
  if(profile?.role!=='system_admin'){setError('Somente o administrador principal pode limpar o ambiente.');return}
  if(resetConfirmation!=='ZERAR MEGA ESCALA'){setError('Digite exatamente ZERAR MEGA ESCALA para confirmar.');return}
  if(!resetAdminPassword){setError('Informe sua senha atual de administrador.');return}
  if(!confirm('ATENÇÃO: serão apagados todos os eventos, mapas de funções por evento, designações, solicitações e notificações de teste. Todas as contas, qualificações, funções e preferências dos usuários serão preservadas. Continuar?'))return
  setBusy(true);setError('');setNotice('')
  try{
   const result=await invokeAdmin({action:'reset_test_environment',current_password:resetAdminPassword,confirmation:resetConfirmation}) as {success?:boolean;deleted_accounts?:number;message?:string}
   if(result.success===false)throw new Error(result.message||'A limpeza terminou com pendências de autenticação.')
   setResetAdminPassword('');setResetConfirmation('')
   setNotice('Agendas e dados operacionais de teste apagados. Todas as contas, funções habilitadas e preferências foram preservadas.')
   await loadUsers()
  }catch(err){setError(err instanceof Error?err.message:'Não foi possível limpar o ambiente.')}
  finally{setBusy(false)}
 }

 if(loading)return <main className="center-screen"><LoaderCircle className="spin" size={28}/><span>Carregando Mega Escala...</span></main>
 if(!isSupabaseConfigured||!supabase)return <main className="center-screen"><section className="auth-card setup-card"><Brand logoUrl={churchLogoUrl}/><span className="eyebrow">CONFIGURAÇÃO INICIAL</span><h1>Conecte seu ambiente</h1><p>Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação. Nunca coloque a chave secret no navegador.</p></section><Credit/></main>
 if(!session)return <main className="center-screen login-screen"><section className="auth-card login-card"><Brand logoUrl={churchLogoUrl}/><div className="login-heading"><span className="eyebrow">MEGA CHURCH · ORGANIZAÇÃO E SERVIÇO</span><h1>Bem-vindo de volta.</h1><p>Acesse sua escala e seus compromissos.</p></div>
  <form onSubmit={login}><label htmlFor="username">Usuário</label><div className="input-wrap"><UserRound size={18}/><input id="username" autoComplete="username" placeholder="Seu usuário" value={username} onChange={e=>setUsername(e.target.value)} required/></div><label htmlFor="password">Senha</label><div className="input-wrap"><LockKeyhole size={18}/><input id="password" type="password" autoComplete="current-password" placeholder="Sua senha" value={password} onChange={e=>setPassword(e.target.value)} required/></div>{error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}<button className="primary-button" disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:null}Entrar no Mega Escala</button></form>
  <button className="text-button" onClick={()=>{setShowBootstrap(v=>!v);setError('');setNotice('')}}>Primeiro acesso administrativo</button>
  {showBootstrap&&<form className="bootstrap-box" onSubmit={bootstrap}><strong>Provisionar administrador inicial</strong><p>Informe a chave de provisionamento definida nos Secrets da Edge Function no Supabase. Ela não fica salva no navegador.</p><input type="password" placeholder="Chave de provisionamento" value={bootstrapSecret} onChange={e=>setBootstrapSecret(e.target.value)} required/>{error&&<p className="feedback error">{error}</p>}<button className="secondary-button" disabled={busy}>Criar administrador inicial</button></form>}
  <p className="login-note">O acesso é fornecido pela liderança da igreja. Não há cadastro público.</p></section><Credit/></main>
 if(!profile)return <main className="center-screen"><section className="auth-card setup-card"><Brand logoUrl={churchLogoUrl}/><LoaderCircle className="spin" size={24}/><h1>Preparando seu acesso</h1><p>Consultando seu cadastro no banco de dados.</p>{error&&<p className="feedback error">{error}</p>}<button className="secondary-button" onClick={logout}>Sair</button></section></main>
 if(!profile.active)return <main className="center-screen"><section className="auth-card setup-card"><Brand logoUrl={churchLogoUrl}/><h1>Acesso desativado</h1><p>Converse com a liderança da Mega Church.</p><button className="secondary-button" onClick={logout}>Sair</button></section></main>
 if(profile.must_change_password)return <main className="center-screen"><section className="auth-card setup-card"><Brand logoUrl={churchLogoUrl}/><span className="eyebrow">PRIMEIRO ACESSO · SEGURANÇA</span><h1>Crie sua senha pessoal</h1><p>Por segurança, você precisa substituir a senha temporária antes de continuar.</p><form className="stack-form" onSubmit={changePassword}><label>Nova senha</label><input type="password" minLength={10} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Mínimo de 10 caracteres" required/><label>Confirme a nova senha</label><input type="password" minLength={10} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Digite novamente" required/>{error&&<p className="feedback error">{error}</p>}<button className="primary-button" disabled={busy}>{busy?'Salvando...':'Salvar nova senha'}</button></form><button className="text-button" onClick={logout}>Sair</button></section></main>

 const isAdmin=profile.role==='system_admin'||profile.role==='leader',isSystemAdmin=profile.role==='system_admin',firstName=profile.full_name.trim().split(' ')[0]||profile.username||'Olá'
 const today=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date())
 const navItems=isAdmin?[...volunteerNav.filter(item=>item.label!=='Solicitações'),{label:'Organização das escalas',icon:CalendarDays},...(profile.role==='leader'?[{label:'Relatórios e indicadores',icon:BarChart3},{label:'Histórico e auditoria',icon:ShieldCheck}]:[]),{label:'Administração',icon:Settings}]:volunteerNav
 return <main className="dashboard-shell">{mobileNavOpen&&<button className="mobile-scrim" onClick={()=>setMobileNavOpen(false)} aria-label="Fechar menu"/>}
  <aside className={`sidebar ${mobileNavOpen?'sidebar-open':''}`}><div className="sidebar-brand"><div className={`logo-placeholder ${churchLogoUrl ? "has-church-logo" : ""}`}>{churchLogoUrl?<img src={churchLogoUrl} alt="Logotipo da igreja"/>:<><Church size={30}/><span>LOGOTIPO<br/>DA IGREJA</span></>}</div><div className="brand-copy"><strong>Mega <em>Escala</em></strong><small>Servindo com excelência</small></div></div><div className="sidebar-divider"/>
   <nav className="main-nav">{navItems.map(({label,icon:Icon})=><button key={label} className={`nav-link ${activePage===label?'active':''}`} onClick={()=>{setActivePage(label);setMobileNavOpen(false)}}><Icon size={19}/><span>{label}</span></button>)}</nav>
   <div className="sidebar-verse"><Star size={15}/><p>“Cada um exerça o dom que recebeu para servir os outros.”</p><span>1 Pedro 4:10</span></div><div className="sidebar-bottom"><div className="connection-status"><span className="online-dot"/> Sistema conectado</div></div>
  </aside>
  <section className="workspace"><header className="topbar"><button className="mobile-menu-button icon-button" onClick={()=>setMobileNavOpen(true)} aria-label="Abrir menu"><Menu size={20}/></button><button type="button" className="topbar-brand topbar-home-link" onClick={()=>{setActivePage('Painel principal');setMobileNavOpen(false);setSettingsOpen(false)}} aria-label="Voltar ao painel principal"><span className="eyebrow">MEGA CHURCH</span><strong>Mega <em>Escala</em></strong></button><div className="topbar-spacer"/><div className="today-block"><CalendarDays size={18}/><span>{today}</span></div><div className="topbar-divider"/><button className="icon-button" onClick={()=>setActivePage('Notificações')} aria-label="Notificações"><Bell size={19}/></button>
   <div className="settings-wrap"><button className={`icon-button settings-button ${settingsOpen?'selected':''}`} onClick={()=>setSettingsOpen(v=>!v)} aria-label="Configurações"><Cog size={21}/></button>{settingsOpen&&<><button className="dropdown-dismiss" onClick={()=>setSettingsOpen(false)} aria-label="Fechar configurações"/><div className="settings-menu"><div className="settings-menu-title"><Settings size={16}/> Acesso rápido</div>{isAdmin&&<button className="settings-menu-item" onClick={()=>{setActivePage('Administração');setSettingsOpen(false)}}><Users size={17}/><span>Gerenciar usuários</span></button>}{profile.role==='leader'&&<button className="settings-menu-item" onClick={()=>{setActivePage('Identidade da igreja');setSettingsOpen(false);setLogoMessage('')}}><ImagePlus size={17}/><span>Logotipo da igreja</span></button>}<button className="settings-menu-item" onClick={()=>{setActivePage('Meu perfil');setSettingsOpen(false)}}><UserRound size={17}/><span>Meu perfil</span></button><div className="menu-separator"/><button className="settings-menu-item logout-item" onClick={logout}><LogOut size={17}/><span>Sair do sistema</span></button></div></>}</div>
   <button className="header-logout" onClick={logout} title="Sair do sistema" aria-label="Sair do sistema"><LogOut size={17}/><span>Sair</span></button><button className="account-chip" onClick={()=>setActivePage('Meu perfil')}><span className="avatar">{firstName.slice(0,1).toUpperCase()}</span><span className="account-name">{firstName}</span><ChevronDown size={14}/></button></header>
   <div className="page-content">{error&&<p className="feedback error"><AlertCircle size={16}/>{error}</p>}{notice&&<p className="feedback success"><CheckCircle2 size={16}/>{notice}</p>}
    {activePage==='Painel principal'?<><section className="hero-banner"><div className="hero-copy"><span className="eyebrow">{isAdmin?'ÁREA DE LIDERANÇA':'ORGANIZAÇÃO E SERVIÇO'}</span><h1>Olá, <span>{firstName}</span>.</h1><p>{isAdmin?'Organize a equipe e prepare os próximos momentos de serviço.':'Sua dedicação faz parte de algo maior. Confira seus próximos compromissos.'}</p></div><div className="hero-art"><div className="hero-cross">✝</div><div className="hero-orbit"/></div></section>
     {profile.role==='volunteer'&&<ConvocationBanner userId={profile.id} onOpen={()=>setActivePage('Minha escala')}/>}
     <div className="section-heading"><div><span className="eyebrow">VISÃO GERAL</span><h2>Seu espaço de serviço</h2></div><span className="role-pill"><ShieldCheck size={14}/>{isSystemAdmin?'Administrador principal':profile.role==='leader'?'Líder':'Servo do Senhor'}</span></div>
     <section className="feature-grid"><button className="feature-card feature-primary" onClick={()=>setActivePage('Minha escala')}><span className="feature-icon"><CalendarCheck size={27}/></span><div><h3>Minha escala</h3><p>Seus próximos eventos e compromissos.</p></div><span className="feature-link">Ver minha escala →</span></button>{isAdmin&&<button className="feature-card feature-schedule-admin" onClick={()=>setActivePage('Organização das escalas')}><span className="feature-icon"><CalendarDays size={25}/></span><div><h3>Organização de Escalas</h3><p>Criar, organizar e gerar escalas da equipe.</p></div><span className="feature-link">Organizar escalas →</span></button>}{profile.role==='leader'&&<><button className="feature-card feature-report-admin" onClick={()=>setActivePage('Relatórios e indicadores')}><span className="feature-icon"><BarChart3 size={25}/></span><div><h3>Relatórios e indicadores</h3><p>Acompanhar participação, confirmações e vagas.</p></div><span className="feature-link">Ver indicadores →</span></button><button className="feature-card" onClick={()=>setActivePage('Histórico e auditoria')}><span className="feature-icon"><ShieldCheck size={25}/></span><div><h3>Histórico e auditoria</h3><p>Consultar escalas anteriores e atividades registradas.</p></div><span className="feature-link">Consultar registros →</span></button></>}<button className="feature-card" onClick={()=>setActivePage('Escala geral')}><span className="feature-icon"><CalendarDays size={25}/></span><div><h3>Escala geral</h3><p>Programação da equipe.</p></div></button><button className="feature-card" onClick={()=>setActivePage('Notificações')}><span className="feature-icon"><Bell size={25}/></span><div><h3>Notificações</h3><p>Avisos e atualizações importantes.</p></div></button><button className="feature-card" onClick={()=>setActivePage('Meu perfil')}><span className="feature-icon"><UserRound size={25}/></span><div><h3>Meu perfil</h3><p>Seus dados e preferências.</p></div></button></section>
     
    </>:activePage==='Administração'&&isAdmin?<section className="panel admin-panel"><div className="admin-heading"><div><span className="eyebrow">CONTROLE DE ACESSO</span><h2>Usuários do Mega Escala</h2><p>Cadastre e gerencie Líderes e Servos do Senhor.</p></div><button className="primary-button compact" onClick={()=>{setNewQualifications([]);setShowCreate(true)}}><Plus size={17}/> Cadastrar usuário</button></div>
      {editingUser&&<form className="create-user-form" onSubmit={saveUserEdits}><div className="form-title"><strong>Editar cadastro: {editingUser.full_name}</strong><button type="button" className="text-button" onClick={()=>setEditingUser(null)}>Cancelar</button></div><label>Nome completo</label><input value={editName} onChange={e=>setEditName(e.target.value)} required/><div className="new-user-competencies"><strong>Funções habilitadas para esta pessoa</strong><p>Marque todas as funções que ela pode assumir. As escalas anteriores não serão alteradas.</p><div className="function-choice-grid">{availableFunctions.map(fn=><label className="function-choice" key={fn.id}><input type="checkbox" checked={editQualifications.includes(fn.id)} onChange={e=>setEditQualifications(old=>e.target.checked?[...old,fn.id]:old.filter(id=>id!==fn.id))}/><span>{fn.name}</span></label>)}</div></div><button className="primary-button" disabled={busy}>{busy?'Salvando...':'Salvar alterações'}</button></form>}
      {showCreate&&<form className="create-user-form" onSubmit={createUser}><div className="form-title"><strong>Novo usuário</strong><button type="button" className="text-button" onClick={()=>setShowCreate(false)}>Cancelar</button></div><label>Nome completo</label><input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Nome e sobrenome" required/><label>Nome de usuário para login</label><input value={newUsername} onChange={e=>setNewUsername(e.target.value)} placeholder="Ex.: maria.silva" minLength={3} pattern="[A-Za-z0-9._-]+" required/><label>Perfil</label><select value={newRole} onChange={e=>setNewRole(e.target.value as 'leader'|'volunteer')}><option value="volunteer">Servo do Senhor</option><option value="leader">Líder</option></select><div className="new-user-competencies"><strong>O que essa pessoa sabe fazer?</strong><p>Marque todas as funções em que ela está habilitada. O sistema usará essas competências ao montar as escalas.</p><div className="function-choice-grid">{availableFunctions.map(fn=><label className="function-choice" key={fn.id}><input type="checkbox" checked={newQualifications.includes(fn.id)} onChange={e=>setNewQualifications(old=>e.target.checked?[...old,fn.id]:old.filter(id=>id!==fn.id))}/><span>{fn.name}</span></label>)}</div></div><p className="form-hint">A senha temporária é definida nos Secrets do servidor. No primeiro acesso, a pessoa será obrigada a criar uma senha pessoal.</p><button className="primary-button" disabled={busy}>{busy?'Cadastrando...':'Criar usuário'}</button></form>}
      <div className="user-table-wrap"><table className="user-table"><thead><tr><th>Pessoa</th><th>Perfil</th><th>Status</th><th>Ações</th></tr></thead><tbody>{users.filter(u=>u.role!=='system_admin').map(u=><tr key={u.id}><td><strong>{u.full_name}</strong><small>@{u.username??'sem usuário'}</small></td><td>{u.role==='leader'?'Líder':'Servo do Senhor'}</td><td><span className={`status-pill ${u.active?'status-active':'status-off'}`}>{u.active?'Ativo':'Inativo'}</span></td><td><div className="user-actions"><button title="Editar cadastro e funções" onClick={()=>openEditUser(u)} disabled={busy}><Pencil size={16}/></button><button title="Redefinir senha" onClick={()=>userAction('reset_password',u)} disabled={busy}><RotateCcw size={16}/></button><button title={u.active?'Desativar':'Ativar'} onClick={()=>userAction('set_active',u)} disabled={busy}><UserX size={16}/></button><button title="Excluir usuário" onClick={()=>userAction('delete_user',u)} disabled={busy}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table>{users.filter(u=>u.role!=='system_admin').length===0&&<div className="empty-state"><Users size={24}/><strong>Nenhum usuário cadastrado</strong><p>Comece criando o primeiro acesso da equipe.</p></div>}</div>
      {isSystemAdmin&&<section className="panel reset-environment-panel"><div className="admin-heading"><div><span className="eyebrow">ZONA DE SEGURANÇA</span><h3>Ambiente de testes</h3><p>Apaga somente as agendas e os dados operacionais de teste. As contas e configurações da equipe permanecem.</p></div><span className="status-pill status-off">Ação irreversível</span></div><ul className="reset-scope"><li>Apaga todos os eventos, mapas de funções por evento e designações geradas.</li><li>Apaga solicitações e notificações relacionadas aos testes.</li><li>Preserva todas as contas, funções habilitadas e preferências dos usuários.</li><li>Preserva as funções personalizadas e o logotipo da igreja.</li></ul><form className="create-user-form" onSubmit={resetTestEnvironment}><label>Senha atual do administrador</label><input type="password" autoComplete="current-password" value={resetAdminPassword} onChange={e=>setResetAdminPassword(e.target.value)} required/><label>Digite ZERAR MEGA ESCALA para confirmar a limpeza das agendas</label><input value={resetConfirmation} onChange={e=>setResetConfirmation(e.target.value)} placeholder="ZERAR MEGA ESCALA" required/><button className="primary-button danger-button" disabled={busy||!resetAdminPassword||resetConfirmation!=='ZERAR MEGA ESCALA'}>{busy?'Limpando ambiente...':'Apagar dados de teste'}</button></form></section>}
     </section>:activePage==='Identidade da igreja'&&profile.role==='leader'?<section className="panel church-branding-panel"><div className="admin-heading"><div><span className="eyebrow">PERSONALIZAÇÃO</span><h2>Identidade da igreja</h2><p>Envie o logotipo oficial. A alteração será aplicada automaticamente na identificação do sistema.</p></div><span className="feature-icon"><ImagePlus size={24}/></span></div><div className="church-logo-preview">{churchLogoUrl?<img src={churchLogoUrl} alt="Prévia do logotipo da igreja"/>:<div className="church-logo-empty"><Church size={38}/><strong>Nenhum logotipo enviado</strong><span>A prévia aparecerá aqui.</span></div>}</div><div className="church-logo-controls"><label className="primary-button upload-logo-button"><Upload size={17}/>{logoBusy?'Enviando logotipo...':churchLogoUrl?'Alterar logotipo':'Enviar logotipo'}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={logoBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void uploadChurchLogo(file);e.currentTarget.value=''}}/></label><span className="form-hint">PNG, JPG, WEBP ou SVG · até 15 MB. O sistema preserva o formato e a transparência original do logotipo.</span></div>{logoMessage&&<p className={`feedback ${logoMessage.startsWith('Logotipo')?'success':'error'}`}>{logoMessage}</p>}<p className="form-hint">O logotipo será mostrado na tela de entrada e no menu lateral para todos os usuários. Somente o Líder pode alterar essa identidade.</p></section>:activePage==='Organização das escalas'?<ScheduleManager/>:activePage==='Relatórios e indicadores'&&profile.role==='leader'?<ReportsDashboard/>:activePage==='Histórico e auditoria'&&profile.role==='leader'?<HistoryAudit/>:activePage==='Minha escala'?<PublishedSchedules userId={profile.id} mode="mine" isVolunteer={profile.role==='volunteer'}/>:activePage==='Escala geral'?<PublishedSchedules userId={profile.id} mode="general" isVolunteer={profile.role==='volunteer'}/>:activePage==='Solicitações'&&profile.role==='volunteer'?<SwapRequests userId={profile.id}/>:activePage==='Notificações'?<NotificationCenter userId={profile.id} isLeader={isAdmin}/>:activePage==='Meu perfil'?<VolunteerPreferences userId={profile.id} fullName={profile.full_name}/>:<section className="panel page-placeholder"><span className="feature-icon"><Cog size={27}/></span><span className="eyebrow">MEGA ESCALA</span><h2>{activePage}</h2><p>Esta área será conectada às operações de escala, disponibilidade e notificações na próxima etapa.</p><button className="secondary-button" onClick={()=>setActivePage('Painel principal')}>Voltar ao painel</button></section>}
   </div><footer className="app-footer"><span>Mega Escala <small>v0.3 · MEGA CHURCH</small></span><span>Desenvolvido por Walmen Teodoro</span><span className="footer-secure"><ShieldCheck size={14}/> Ambiente protegido</span></footer>
  </section>
 </main>
}
function Brand({logoUrl}:{logoUrl?:string}){return <div className={`brand-lockup ${logoUrl?'brand-lockup-church':''}`}><div className={`brand-mark ${logoUrl?'brand-mark-image':''}`}>{logoUrl?<img src={logoUrl} alt="Logotipo da igreja"/>:<Church size={25}/>}</div><div className="brand-copy"><span className="eyebrow">MEGA CHURCH</span><strong>Mega <em>Escala</em></strong></div></div>}
function Credit(){return <p className="auth-credit">Desenvolvido por Walmen Teodoro</p>}
