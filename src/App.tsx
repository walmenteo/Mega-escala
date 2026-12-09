import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  CalendarCheck, CalendarDays, Bell, UserRound, ShieldCheck, Church,
  LogOut, LoaderCircle, LockKeyhole, Mail, AlertCircle,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Profile = {
  id: string
  full_name: string
  role: 'leader' | 'volunteer'
  active: boolean
}

const modules = [
  { title: 'Minha escala', description: 'Veja seus próximos compromissos e funções.', icon: CalendarCheck },
  { title: 'Escala geral', description: 'Consulte a programação de toda a equipe.', icon: CalendarDays },
  { title: 'Notificações', description: 'Acompanhe avisos e solicitações importantes.', icon: Bell },
  { title: 'Meu perfil', description: 'Gerencie seus dados e disponibilidade.', icon: UserRound },
]

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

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

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) {
      setProfile(null)
      return
    }

    let mounted = true
    supabase
      .from('profiles')
      .select('id, full_name, role, active')
      .eq('id', session.user.id)
      .single()
      .then(({ data, error: profileError }) => {
        if (!mounted) return
        if (profileError) {
          setError('Sua conta entrou, mas não conseguimos carregar seu perfil. Confira se a migração SQL foi executada.')
          return
        }
        setProfile(data as Profile)
      })

    return () => { mounted = false }
  }, [session])

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError('')
    setNotice('')
    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (loginError) setError('Não foi possível entrar. Confira o e-mail e a senha.')
    setSubmitting(false)
  }

  async function handleLogout() {
    if (!supabase) return
    await supabase.auth.signOut()
    setPassword('')
    setNotice('')
  }

  if (loading) {
    return <main className="center-screen"><LoaderCircle className="spin" size={28} /><span>Carregando Mega Escala...</span></main>
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <main className="center-screen">
        <section className="setup-card">
          <Brand />
          <h1>Falta conectar o Supabase</h1>
          <p>Configure o arquivo <code>.env.local</code> com a URL do projeto e a chave Publishable. Não use a senha do banco nem uma chave secret.</p>
          <div className="setup-steps"><strong>Variáveis necessárias</strong><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div>
        </section>
      </main>
    )
  }

  if (!session) {
    return (
      <main className="center-screen">
        <section className="login-card">
          <Brand />
          <div className="login-heading">
            <span className="eyebrow">MEGA CHURCH</span>
            <h1>Bem-vindo de volta</h1>
            <p>Entre com seu acesso ao Mega Escala.</p>
          </div>
          <form onSubmit={handleLogin}>
            <label htmlFor="email">E-mail</label>
            <div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="username" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} required /></div>
            <label htmlFor="password">Senha</label>
            <div className="input-wrap"><LockKeyhole size={18} /><input id="password" type="password" autoComplete="current-password" placeholder="Sua senha" value={password} onChange={e => setPassword(e.target.value)} required /></div>
            {error && <p className="feedback error"><AlertCircle size={16} />{error}</p>}
            {notice && <p className="feedback success">{notice}</p>}
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? <LoaderCircle className="spin" size={18} /> : null}
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>
          <p className="login-note">O acesso é criado pelo Líder. Não há cadastro público.</p>
        </section>
        <Credit />
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="center-screen">
        <section className="setup-card">
          <Brand />
          <LoaderCircle className="spin" size={24} />
          <h1>Preparando seu perfil</h1>
          <p>Estamos consultando seu cadastro. Se esta tela continuar, confira se a conta foi criada depois da migração inicial e se o perfil existe na tabela profiles.</p>
          {error && <p className="feedback error"><AlertCircle size={16} />{error}</p>}
          <button className="secondary-button" onClick={handleLogout}>Sair</button>
        </section>
      </main>
    )
  }

  if (!profile.active) {
    return <main className="center-screen"><section className="setup-card"><Brand /><h1>Acesso desativado</h1><p>Converse com o Líder da Mega Church para verificar seu acesso.</p><button className="secondary-button" onClick={handleLogout}>Sair</button></section></main>
  }

  const isLeader = profile.role === 'leader'

  return (
    <main className="app-shell">
      <header className="topbar">
        <Brand />
        <div className="account-area">
          <span className="role-pill"><ShieldCheck size={14} />{isLeader ? 'Líder' : 'Servo do Senhor'}</span>
          <button className="icon-button" onClick={handleLogout} aria-label="Sair" title="Sair"><LogOut size={18} /></button>
        </div>
      </header>

      <section className="welcome">
        <span className="eyebrow">{isLeader ? 'ÁREA DE LIDERANÇA' : 'ORGANIZAÇÃO E SERVIÇO'}</span>
        <h1>Olá, <span>{profile.full_name || session.user.email?.split('@')[0] || 'seja bem-vindo'}</span></h1>
        <p>{isLeader ? 'Gerencie a equipe e organize os próximos serviços da Mega Church.' : 'Acompanhe seus compromissos e mantenha sua disponibilidade atualizada.'}</p>
      </section>

      <section className="module-grid" aria-label="Áreas do sistema">
        {modules.map(({ title, description, icon: Icon }) => (
          <button className="module-card" key={title} type="button" disabled>
            <span className="module-icon"><Icon size={23} strokeWidth={1.8} /></span>
            <strong>{title}</strong>
            <span>{description}</span>
            <small>Em preparação</small>
          </button>
        ))}
      </section>

      {isLeader && <section className="leader-panel"><div><ShieldCheck size={20} /><strong>Área do Líder</strong></div><p>O painel de gestão de voluntários, funções, eventos e geração de escalas será habilitado na próxima etapa.</p></section>}
      <footer><span>Mega Church</span><span>Desenvolvido por Walmen Teodoro</span></footer>
    </main>
  )
}

function Brand() {
  return <div className="brand-lockup"><div className="brand-mark"><Church size={24} /></div><div className="brand-copy"><span className="eyebrow">MEGA CHURCH</span><strong>Mega Escala</strong></div></div>
}

function Credit() {
  return <p className="auth-credit">Desenvolvido por Walmen Teodoro</p>
}
