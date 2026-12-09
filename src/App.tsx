import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, Bell, CalendarCheck, CalendarDays, ChevronDown, Church,
  ClipboardList, Cog, Home, LoaderCircle,
  LockKeyhole, LogOut, Mail, Menu, Settings, ShieldCheck, SlidersHorizontal,
  Users, UserRound, AlertCircle, ArrowRightLeft, Star,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Profile = {
  id: string
  full_name: string
  role: 'leader' | 'volunteer'
  active: boolean
}

type NavItem = { label: string; icon: typeof Home }

const volunteerNav: NavItem[] = [
  { label: 'Painel principal', icon: Home },
  { label: 'Minha escala', icon: CalendarCheck },
  { label: 'Escala geral', icon: CalendarDays },
  { label: 'Solicitações', icon: ArrowRightLeft },
  { label: 'Notificações', icon: Bell },
  { label: 'Meu perfil', icon: UserRound },
]

const leaderActions = [
  { label: 'Cadastrar usuário', icon: Users },
  { label: 'Editar cadastros', icon: UserRound },
  { label: 'Redefinir senha', icon: LockKeyhole },
  { label: 'Ativar / desativar', icon: Activity },
  { label: 'Excluir usuário', icon: UserRound },
  { label: 'Funções e qualificações', icon: ShieldCheck },
  { label: 'Configurações do sistema', icon: SlidersHorizontal },
]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [activePage, setActivePage] = useState('Painel principal')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let mounted = true
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return
      if (sessionError) setError(sessionError.message)
      setSession(data.session)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      if (!nextSession) setProfile(null)
    })
    return () => { mounted = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) { setProfile(null); return }
    let mounted = true
    supabase.from('profiles').select('id, full_name, role, active').eq('id', session.user.id).single()
      .then(({ data, error: profileError }) => {
        if (!mounted) return
        if (profileError) {
          setError('Não foi possível carregar seu perfil. Confira se a migração SQL foi executada e se seu cadastro existe.')
          return
        }
        setProfile(data as Profile)
      })
    return () => { mounted = false }
  }, [session])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true); setError('')
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (loginError) setError('Não foi possível entrar. Confira seu e-mail e sua senha.')
    setSubmitting(false)
  }

  async function handleLogout() {
    if (!supabase) return
    await supabase.auth.signOut()
    setPassword(''); setSettingsOpen(false)
  }

  if (loading) return <main className="center-screen"><LoaderCircle className="spin" size={28} /><span>Carregando Mega Escala...</span></main>

  if (!isSupabaseConfigured || !supabase) return (
    <main className="center-screen">
      <section className="auth-card setup-card">
        <Brand />
        <span className="eyebrow">CONFIGURAÇÃO INICIAL</span>
        <h1>Conecte seu ambiente</h1>
        <p>Configure o arquivo <code>.env.local</code> com a URL do projeto e a chave Publishable do Supabase. Nunca use a senha do banco ou uma chave secret no navegador.</p>
        <div className="setup-steps"><strong>Variáveis necessárias</strong><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div>
      </section>
      <Credit />
    </main>
  )

  if (!session) return (
    <main className="center-screen login-screen">
      <section className="auth-card login-card">
        <Brand />
        <div className="login-heading">
          <span className="eyebrow">MEGA CHURCH · ORGANIZAÇÃO E SERVIÇO</span>
          <h1>Bem-vindo de volta.</h1>
          <p>Entre para acompanhar sua escala e seus compromissos.</p>
        </div>
        <form onSubmit={handleLogin}>
          <label htmlFor="email">E-mail</label>
          <div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="username" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          <label htmlFor="password">Senha</label>
          <div className="input-wrap"><LockKeyhole size={18} /><input id="password" type="password" autoComplete="current-password" placeholder="Sua senha" value={password} onChange={e => setPassword(e.target.value)} required /></div>
          {error && <p className="feedback error"><AlertCircle size={16} />{error}</p>}
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? <LoaderCircle className="spin" size={18} /> : null}{submitting ? 'Entrando...' : 'Entrar no Mega Escala'}</button>
        </form>
        <p className="login-note">O acesso é fornecido pela liderança da igreja. Não há cadastro público.</p>
      </section>
      <Credit />
    </main>
  )

  if (!profile) return (
    <main className="center-screen"><section className="auth-card setup-card"><Brand /><LoaderCircle className="spin" size={24} /><h1>Preparando seu acesso</h1><p>Estamos consultando seu cadastro. Se esta tela continuar, confira se seu perfil foi criado no banco de dados.</p>{error && <p className="feedback error"><AlertCircle size={16} />{error}</p>}<button className="secondary-button" onClick={handleLogout}>Sair</button></section></main>
  )

  if (!profile.active) return <main className="center-screen"><section className="auth-card setup-card"><Brand /><h1>Acesso desativado</h1><p>Converse com a liderança da Mega Church para verificar seu acesso.</p><button className="secondary-button" onClick={handleLogout}>Sair</button></section></main>

  const isLeader = profile.role === 'leader'
  const navItems = isLeader ? [...volunteerNav, { label: 'Administração', icon: Settings }] : volunteerNav
  const firstName = profile.full_name?.trim().split(' ')[0] || session.user.email?.split('@')[0] || 'bem-vindo'
  const today = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())

  return (
    <main className="dashboard-shell">
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <button className="logo-placeholder" type="button" aria-label="Área reservada para o logotipo da igreja">
            <Church size={30} />
            <span>LOGOTIPO<br/>DA IGREJA</span>
          </button>
          <div className="brand-copy"><strong>Mega <em>Escala</em></strong><small>Servindo com excelência</small></div>
        </div>
        <div className="sidebar-divider" />
        <nav className="main-nav" aria-label="Navegação principal">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-link ${activePage === label ? 'active' : ''}`} onClick={() => { setActivePage(label); setMobileNavOpen(false) }}>
              <Icon size={19} /><span>{label}</span>
              {label === 'Notificações' && <i className="nav-dot" />}
              {label === 'Administração' && <ChevronDown size={15} className="nav-chevron" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-verse">
          <Star size={15} />
          <p>“Cada um exerça o dom que recebeu para servir os outros.”</p>
          <span>1 Pedro 4:10</span>
        </div>
        <div className="sidebar-bottom"><span className="online-dot" /> Sistema conectado</div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <button className="mobile-menu-button icon-button" aria-label="Abrir menu" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="topbar-brand"><span className="eyebrow">MEGA CHURCH</span><strong>Mega <em>Escala</em></strong></div>
          <div className="topbar-spacer" />
          <div className="today-block"><CalendarDays size={18}/><span>{today}</span></div>
          <div className="topbar-divider" />
          <button className="icon-button notification-button" aria-label="Notificações" onClick={() => setActivePage('Notificações')}><Bell size={19}/></button>
          <div className="settings-wrap">
            <button className={`icon-button settings-button ${settingsOpen ? 'selected' : ''}`} aria-label="Configurações" title="Configurações" onClick={() => setSettingsOpen(v => !v)}><Cog size={21}/></button>
            {settingsOpen && <><button className="dropdown-dismiss" aria-label="Fechar configurações" onClick={() => setSettingsOpen(false)} /><div className="settings-menu">
              <div className="settings-menu-title"><Settings size={16}/> Administração</div>
              {isLeader ? leaderActions.map(({ label, icon: Icon }) => <button key={label} className="settings-menu-item" onClick={() => { setActivePage('Administração'); setSettingsOpen(false) }}><Icon size={17}/><span>{label}</span><small>Em implantação</small></button>) : <div className="settings-readonly">As configurações administrativas são exclusivas do Líder.</div>}
              <div className="menu-separator"/>
              <button className="settings-menu-item logout-item" onClick={handleLogout}><LogOut size={17}/><span>Sair do sistema</span></button>
            </div></>}
          </div>
          <button className="account-chip" onClick={() => setActivePage('Meu perfil')}><span className="avatar">{firstName.slice(0,1).toUpperCase()}</span><span className="account-name">{firstName}</span><ChevronDown size={14}/></button>
        </header>

        <div className="page-content">
          <section className="hero-banner">
            <div className="hero-glow" />
            <div className="hero-copy"><span className="eyebrow">{isLeader ? 'ÁREA DE LIDERANÇA' : 'ORGANIZAÇÃO E SERVIÇO'}</span><h1>Olá, <span>{firstName}</span>.</h1><p>{isLeader ? 'Organize a equipe e prepare os próximos momentos de serviço.' : 'Sua dedicação faz parte de algo maior. Confira seus próximos compromissos.'}</p></div>
            <div className="hero-art"><div className="hero-cross">✝</div><div className="hero-orbit"/></div>
          </section>

          {activePage === 'Painel principal' ? <>
            <div className="section-heading"><div><span className="eyebrow">VISÃO GERAL</span><h2>Seu espaço de serviço</h2></div><span className="role-pill"><ShieldCheck size={14}/>{isLeader ? 'Líder' : 'Servo do Senhor'}</span></div>
            <section className="feature-grid">
              <button className="feature-card feature-primary" onClick={() => setActivePage('Minha escala')}><span className="feature-icon"><CalendarCheck size={27}/></span><div><h3>Minha escala</h3><p>Confira seus próximos eventos e compromissos.</p></div><span className="feature-link">Ver minha escala <ArrowRightLeft size={15}/></span></button>
              <button className="feature-card" onClick={() => setActivePage('Escala geral')}><span className="feature-icon"><CalendarDays size={25}/></span><div><h3>Escala geral</h3><p>Consulte a programação da equipe.</p></div><span className="feature-arrow"><ChevronDown size={18}/></span></button>
              <button className="feature-card" onClick={() => setActivePage('Notificações')}><span className="feature-icon"><Bell size={25}/></span><div><h3>Notificações</h3><p>Avisos e atualizações importantes.</p></div><span className="feature-arrow"><ChevronDown size={18}/></span></button>
              <button className="feature-card" onClick={() => setActivePage('Meu perfil')}><span className="feature-icon"><UserRound size={25}/></span><div><h3>Meu perfil</h3><p>Seus dados, disponibilidade e preferências.</p></div><span className="feature-arrow"><ChevronDown size={18}/></span></button>
            </section>
            <section className="lower-grid">
              <article className="panel upcoming-panel"><div className="panel-heading"><div><CalendarCheck size={18}/><h3>Próximos compromissos</h3></div><span className="panel-tag">MINHA AGENDA</span></div><div className="empty-state"><span className="empty-icon"><CalendarDays size={24}/></span><strong>Nenhum evento publicado ainda</strong><p>Quando a liderança publicar uma escala, seus compromissos aparecerão aqui.</p></div></article>
              <article className="panel status-panel"><div className="panel-heading"><div><Activity size={18}/><h3>Central de atividade</h3></div></div><div className="activity-empty"><span className="activity-line"/><div><strong>Tudo pronto para começar</strong><p>As atualizações da sua equipe aparecerão neste espaço.</p></div></div><div className="panel-foot"><ShieldCheck size={15}/> Seus dados são protegidos por acesso individual.</div></article>
            </section>
          </> : <section className="panel page-placeholder"><span className="feature-icon"><ClipboardList size={27}/></span><span className="eyebrow">MEGA ESCALA</span><h2>{activePage}</h2><p>Esta área está sendo construída e será conectada às operações reais do sistema na próxima etapa.</p><button className="secondary-button" onClick={() => setActivePage('Painel principal')}>Voltar ao painel</button></section>}
        </div>
        <footer className="app-footer"><span>Mega Escala <small>v0.2 · MEGA CHURCH</small></span><span>Desenvolvido por Walmen Teodoro</span><span className="footer-secure"><ShieldCheck size={14}/> Ambiente protegido</span></footer>
      </section>
    </main>
  )
}

function Brand() {
  return <div className="brand-lockup"><div className="brand-mark"><Church size={25}/></div><div className="brand-copy"><span className="eyebrow">MEGA CHURCH</span><strong>Mega <em>Escala</em></strong></div></div>
}

function Credit() { return <p className="auth-credit">Desenvolvido por Walmen Teodoro</p> }
