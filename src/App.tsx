import { CalendarCheck, CalendarDays, Bell, UserRound, ShieldCheck, Church } from 'lucide-react'

const modules = [
  {
    title: 'Minha escala',
    description: 'Veja seus próximos compromissos e funções.',
    icon: CalendarCheck,
  },
  {
    title: 'Escala geral',
    description: 'Consulte a programação de toda a equipe.',
    icon: CalendarDays,
  },
  {
    title: 'Notificações',
    description: 'Acompanhe avisos e solicitações importantes.',
    icon: Bell,
  },
  {
    title: 'Meu perfil',
    description: 'Gerencie seus dados e disponibilidade.',
    icon: UserRound,
  },
]

export default function App() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true"><Church size={25} /></div>
        <div className="brand-copy">
          <span className="eyebrow">MEGA CHURCH</span>
          <strong>Mega Escala</strong>
        </div>
        <span className="role-pill"><ShieldCheck size={14} /> Acesso</span>
      </header>

      <section className="welcome">
        <span className="eyebrow">ORGANIZAÇÃO E SERVIÇO</span>
        <h1>Bem-vindo ao <span>Mega Escala</span></h1>
        <p>Um só lugar para organizar a equipe, acompanhar compromissos e servir com tranquilidade.</p>
      </section>

      <section className="module-grid" aria-label="Áreas do sistema">
        {modules.map(({ title, description, icon: Icon }) => (
          <button className="module-card" key={title} type="button" disabled>
            <span className="module-icon"><Icon size={23} strokeWidth={1.8} /></span>
            <strong>{title}</strong>
            <span>{description}</span>
          </button>
        ))}
      </section>

      <footer>
        <span>Mega Church</span>
        <span>Desenvolvido por Walmen Teodoro</span>
      </footer>
    </main>
  )
}
