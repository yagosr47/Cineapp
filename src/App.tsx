import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured, type Account } from './lib/supabase'
import { ArrowDownToLine, ArrowUpRight, BadgeCheck, Check, ChevronDown, CircleHelp, Clapperboard, Crown, Film, LayoutDashboard, LoaderCircle, LogOut, Mail, Menu, Search, Shield, ShieldAlert, Sparkles, Users, X } from 'lucide-react'

const downloadUrl = 'https://everycine.com/'
const apkDownloadUrl = 'https://ota.fsdffv.com/channel-packages/app-3/ec-ows/EC_mob_ec-ows.apk'
const isAdminRoute = window.location.pathname.startsWith('/admin')
const initials = (name?: string | null, email?: string) => (name?.trim()?.[0] || email?.[0] || 'C').toUpperCase()
const niceDate = (date: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(date))

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [account, setAccount] = useState<Account | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [showInvite, setShowInvite] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [invitePlan, setInvitePlan] = useState<'normal' | 'pro'>('normal')
  const [busy, setBusy] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [isRecovery, setIsRecovery] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
      setAccount(null); setAccounts([])
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const fetchAccounts = useCallback(async (userId: string) => {
    if (!supabase) return
    const { data: profile, error: profileError } = await supabase.from('profiles').select('*').eq('user_id', userId).single()
    if (profileError) {
      setError('Não foi possível carregar seu perfil. Confira a configuração do Supabase.')
      await supabase.auth.signOut()
      return
    }
    if (profile.role !== 'admin') {
      setError('A área administrativa é restrita a administradores.')
      await supabase.auth.signOut()
      return
    }
    setAccount(profile as Account)
    setLoadingAccounts(true)
    const { data, error: listError } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    if (listError) setError('Não foi possível carregar as contas. Verifique as políticas RLS no Supabase.')
    else setAccounts((data || []) as Account[])
    setLoadingAccounts(false)
  }, [])
  useEffect(() => { if (session?.user.id) void fetchAccounts(session.user.id) }, [session?.user.id, fetchAccounts])

  const filteredAccounts = useMemo(() => accounts.filter((item) => {
    const term = search.toLowerCase().trim()
    const matchText = !term || item.email.toLowerCase().includes(term) || (item.display_name || '').toLowerCase().includes(term)
    const matchFilter = filter === 'all' || (filter === 'pro' ? item.plan === 'pro' : filter === 'normal' ? item.plan === 'normal' : item.status === filter)
    return matchText && matchFilter
  }), [accounts, search, filter])

  const updateAccount = async (userId: string, field: 'plan' | 'status', value: string) => {
    if (!supabase) return
    setError(''); setNotice('')
    const { error: updateError } = await supabase.from('profiles').update({ [field]: value }).eq('user_id', userId)
    if (updateError) { setError('Não foi possível atualizar a conta. Verifique se você tem permissão de administrador.'); return }
    setAccounts((current) => current.map((item) => item.user_id === userId ? { ...item, [field]: value } as Account : item))
    if (account?.user_id === userId) setAccount((current) => current ? { ...current, [field]: value } as Account : current)
    setNotice('Conta atualizada com sucesso.')
  }
  const signIn = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    const { error: signInError } = await supabase!.auth.signInWithPassword({ email, password })
    if (signInError) setError('E-mail ou senha inválidos. Confira os dados e tente novamente.')
    setBusy(false)
  }
  const resetPassword = async () => {
    if (!email) { setError('Informe seu e-mail para receber o link de recuperação.'); return }
    setBusy(true); setError('')
    const { error: resetError } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin` })
    setError(resetError ? 'Não foi possível enviar o e-mail. Verifique as configurações de SMTP.' : '')
    setNotice(resetError ? '' : 'Se o e-mail estiver cadastrado, você receberá um link de recuperação.')
    setBusy(false)
  }
  const savePassword = async (event: FormEvent) => {
    event.preventDefault()
    if (newPassword.length < 8) { setError('A senha precisa ter pelo menos 8 caracteres.'); return }
    setBusy(true); setError('')
    const { error: passwordError } = await supabase!.auth.updateUser({ password: newPassword })
    if (passwordError) setError('Não foi possível atualizar a senha. Solicite um novo link de recuperação.')
    else { setIsRecovery(false); setNewPassword(''); setNotice('Senha atualizada com sucesso.') }
    setBusy(false)
  }
  const inviteAccount = async (event: FormEvent) => {
    event.preventDefault(); if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    const { error: inviteError } = await supabase.functions.invoke('admin-create-user', { body: { email: inviteEmail, display_name: inviteName, plan: invitePlan } })
    if (inviteError) setError('Convite não enviado. Confira se a Edge Function admin-create-user está publicada e configurada.')
    else { setNotice(`Convite enviado para ${inviteEmail}.`); setShowInvite(false); setInviteEmail(''); setInviteName(''); if (session) await fetchAccounts(session.user.id) }
    setBusy(false)
  }

  if (!isAdminRoute) return <PublicSite />
  if (!isSupabaseConfigured) return <SetupScreen />
  if (loading) return <div className="loading-screen"><LoaderCircle className="spin" size={26} /><span>Preparando seu espaço</span></div>
  if (isRecovery && session) return <NewPasswordScreen password={newPassword} setPassword={setNewPassword} busy={busy} error={error} onSubmit={savePassword} />
  if (session && !account) return <div className="loading-screen"><LoaderCircle className="spin" size={26} /><span>Verificando acesso administrativo</span></div>
  if (!session) return <LoginScreen email={email} password={password} setEmail={setEmail} setPassword={setPassword} onSubmit={signIn} onReset={resetPassword} busy={busy} error={error} notice={notice} />

  const isAdmin = account?.role === 'admin'
  const activeTotal = accounts.filter((item) => item.status === 'active').length
  const proTotal = accounts.filter((item) => item.plan === 'pro').length
  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <a className="brand" href="#inicio" onClick={() => setMobileMenu(false)}><span className="brand-icon"><Clapperboard size={19} /></span><span>every<span className="brand-light">cine</span><small>PAINEL DE CONTROLE</small></span></a>
      <div className="side-label">ESPAÇO DE TRABALHO</div><nav className="nav-list"><a className="nav-item active" href="#inicio"><LayoutDashboard size={17} />Visão geral</a>{isAdmin && <a className="nav-item" href="#contas"><Users size={17} />Contas <span className="nav-count">{accounts.length}</span></a>}</nav>
      <div className="side-divider" /><div className="side-label">ATALHO</div><a className="nav-item" href={apkDownloadUrl} target="_blank" rel="noreferrer"><ArrowDownToLine size={17} />Baixar o EveryCine <ArrowUpRight className="nav-external" size={14} /></a>
      <div className="sidebar-bottom"><div className="support-card"><div className="support-icon"><CircleHelp size={17} /></div><strong>Precisa de ajuda?</strong><p>Visite o site oficial do EveryCine.</p><a href={downloadUrl} target="_blank" rel="noreferrer">Acessar site <ArrowUpRight size={13} /></a></div><div className="profile-mini"><div className="avatar">{initials(account?.display_name, session.user.email || '')}</div><div className="profile-details"><strong>{account?.display_name || session.user.email?.split('@')[0]}</strong><span>{isAdmin ? 'Administrador' : 'Membro'}</span></div><button className="icon-button logout" aria-label="Sair" onClick={() => supabase?.auth.signOut()}><LogOut size={16} /></button></div></div>
    </aside>
    {mobileMenu && <button className="mobile-scrim" aria-label="Fechar menu" onClick={() => setMobileMenu(false)} />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu-button icon-button" aria-label="Abrir menu" onClick={() => setMobileMenu(!mobileMenu)}><Menu size={19} /></button><span>EveryCine</span><span className="crumb-slash">/</span><strong>{isAdmin ? 'Visão geral' : 'Minha conta'}</strong></div><div className="topbar-right"><span className="secure-label"><Shield size={14} /> Ambiente seguro</span><div className="avatar top-avatar">{initials(account?.display_name, session.user.email || '')}</div></div></header>
      <div className="content-wrap"><section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" />CENTRAL DE ADMINISTRAÇÃO</div><h1>{isAdmin ? 'Visão geral' : `Olá, ${account?.display_name?.split(' ')[0] || 'bem-vindo'}!`}</h1><p>{isAdmin ? 'Acompanhe e gerencie as contas do seu aplicativo.' : 'Gerencie seu acesso e aproveite o melhor do EveryCine.'}</p></div>{isAdmin && <button className="button button-primary" onClick={() => setShowInvite(true)}><span>+</span> Adicionar conta</button>}</section>
        {error && <div className="alert alert-error"><ShieldAlert size={17} />{error}<button onClick={() => setError('')} aria-label="Fechar"><X size={15} /></button></div>}{notice && <div className="alert alert-success"><Check size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Fechar"><X size={15} /></button></div>}
        {isAdmin ? <><section className="stats-grid"><StatCard label="Total de contas" value={accounts.length} icon={<Users size={18} />} note="Contas cadastradas" tone="purple" /><StatCard label="Contas ativas" value={activeTotal} icon={<BadgeCheck size={18} />} note={`${accounts.length ? Math.round(activeTotal / accounts.length * 100) : 0}% da base total`} tone="green" /><StatCard label="Plano Pro" value={proTotal} icon={<Crown size={18} />} note="Acesso premium" tone="amber" /><StatCard label="Plano Normal" value={accounts.filter((item) => item.plan === 'normal').length} icon={<Film size={18} />} note="Acesso padrão" tone="blue" /></section>
          <section className="table-card" id="contas"><div className="section-heading"><div><h2>Contas de usuários</h2><p>Visualize e gerencie os acessos ao aplicativo.</p></div><span className="result-count">{filteredAccounts.length} contas</span></div><div className="table-tools"><label className="search-box"><Search size={16} /><input placeholder="Buscar por nome ou e-mail..." value={search} onChange={(event) => setSearch(event.target.value)} /></label><label className="filter-select"><span>Filtrar:</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">Todas as contas</option><option value="active">Ativas</option><option value="suspended">Suspensas</option><option value="pro">Plano Pro</option><option value="normal">Plano Normal</option></select><ChevronDown size={14} /></label></div>
            <div className="table-scroll"><table><thead><tr><th>USUÁRIO</th><th>PLANO</th><th>STATUS</th><th>CADASTRO</th><th className="actions-heading">AÇÕES</th></tr></thead><tbody>{loadingAccounts ? <tr><td colSpan={5} className="empty-cell"><LoaderCircle className="spin" size={20} /> Carregando contas...</td></tr> : filteredAccounts.length ? filteredAccounts.map((item) => <tr key={item.user_id}><td><div className="user-cell"><div className={`avatar table-avatar avatar-${item.plan}`}>{initials(item.display_name, item.email)}</div><div className="user-meta"><strong>{item.display_name || 'Sem nome'}</strong><span>{item.email}</span></div></div></td><td><span className={`plan-badge ${item.plan}`}><span />{item.plan === 'pro' ? 'Pro' : 'Normal'}</span></td><td><span className={`status-badge ${item.status}`}><span />{item.status === 'active' ? 'Ativa' : 'Suspensa'}</span></td><td className="date-cell">{niceDate(item.created_at)}</td><td className="row-actions"><select className="action-select" aria-label={`Alterar plano de ${item.email}`} value={item.plan} onChange={(event) => updateAccount(item.user_id, 'plan', event.target.value)}><option value="normal">Plano Normal</option><option value="pro">Plano Pro</option></select><button className={`suspend-button ${item.status === 'suspended' ? 'reactivate' : ''}`} onClick={() => updateAccount(item.user_id, 'status', item.status === 'active' ? 'suspended' : 'active')}>{item.status === 'active' ? 'Suspender' : 'Reativar'}</button></td></tr>) : <tr><td colSpan={5} className="empty-cell">Nenhuma conta encontrada com esses filtros.</td></tr>}</tbody></table></div><div className="table-footer"><span>Os planos e status são administrados manualmente.</span><span>Atualizado em tempo real ao salvar</span></div></section>
          <div className="admin-note"><div className="note-icon"><Sparkles size={17} /></div><div><strong>Gerencie seus acessos com facilidade</strong><p>Convide usuários por e-mail e escolha o plano inicial. Você pode alterar o plano ou suspender o acesso a qualquer momento.</p></div><button className="text-link" onClick={() => setShowInvite(true)}>Adicionar usuário <ArrowUpRight size={14} /></button></div>
        </> : <MemberView account={account} email={session.user.email || ''} />}
        <footer className="footer"><span>© {new Date().getFullYear()} EveryCine. Todos os direitos reservados.</span><a href={downloadUrl} target="_blank" rel="noreferrer">everycine.com <ArrowUpRight size={12} /></a></footer>
      </div></main>
    {showInvite && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowInvite(false) }}><div className="modal"><div className="modal-top"><div className="modal-icon"><Mail size={19} /></div><button className="icon-button" aria-label="Fechar" onClick={() => setShowInvite(false)}><X size={18} /></button></div><h2>Adicionar nova conta</h2><p>Envie um convite por e-mail para criar o acesso.</p><form onSubmit={inviteAccount} className="invite-form"><label>Nome completo<input required placeholder="Ex.: Ana Souza" value={inviteName} onChange={(event) => setInviteName(event.target.value)} /></label><label>E-mail de acesso<input required type="email" placeholder="nome@exemplo.com" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} /></label><label>Plano inicial<select value={invitePlan} onChange={(event) => setInvitePlan(event.target.value as 'normal' | 'pro')}><option value="normal">Normal — acesso padrão</option><option value="pro">Pro — acesso premium</option></select></label><div className="modal-foot"><button type="button" className="button button-quiet" onClick={() => setShowInvite(false)}>Cancelar</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : <Mail size={15} />} Enviar convite</button></div></form></div></div>}
  </div>
}

function PublicSite() {
  return <div className="public-site">
    <header className="site-nav"><a className="site-brand" href="#inicio"><span className="brand-icon"><Clapperboard size={19} /></span><span>every<span className="brand-light">cine</span></span></a><nav><a href="#experiencia">O app</a><a href="#planos">Planos</a><a href="#sobre">Sobre</a></nav><div className="site-nav-actions"><a className="site-admin-link" href="/admin">Painel admin</a><a className="button button-primary site-download-small" href={apkDownloadUrl} target="_blank" rel="noreferrer"><ArrowDownToLine size={15} /> Baixar app</a></div></header>
    <main>
      <section className="site-hero" id="inicio"><div className="hero-bg"/><div className="hero-shade"/><div className="hero-copy"><div className="hero-kicker"><span className="eyebrow-dot"/> SEU PRÓXIMO FILME COMEÇA AQUI</div><h1>Histórias incríveis.<br/><em>Em qualquer lugar.</em></h1><p>Filmes e séries para acompanhar seus momentos. Descubra o EveryCine para Android.</p><div className="hero-actions"><a className="button button-primary hero-download" href={apkDownloadUrl} target="_blank" rel="noreferrer"><ArrowDownToLine size={17}/> Baixar o app Android <ArrowUpRight size={15}/></a><a className="hero-secondary" href="#experiencia">Conheça o EveryCine <span>↓</span></a></div><div className="hero-proof"><span className="proof-icon"><Film size={15}/></span><span><strong>Sua diversão, do seu jeito</strong><small>Disponível no site oficial EveryCine</small></span></div></div><div className="hero-poster"><div className="poster-glow"/><div className="poster-caption"><span>EVERYCINE ORIGINAL</span><strong>Uma nova<br/>história espera.</strong><small>Descubra agora <ArrowUpRight size={12}/></small></div></div><div className="hero-bottom"><span>© EVERYCINE · FILMES &amp; SÉRIES</span><a href="#experiencia">ROLE PARA DESCOBRIR <span>↓</span></a></div></section>
      <section className="site-intro" id="experiencia"><div className="site-section-kicker"><span/> UMA EXPERIÊNCIA FEITA PARA VOCÊ</div><div className="intro-grid"><h2>Seu entretenimento<br/>em <em>outro nível.</em></h2><p>Um espaço para encontrar filmes e séries e aproveitar cada momento. Baixe o aplicativo, entre na sua conta e descubra o que assistir hoje.</p></div><div className="feature-grid"><article className="feature-card"><div className="feature-icon violet"><Film size={19}/></div><span>01 — DESCUBRA</span><h3>Um mundo de histórias</h3><p>Explore o universo EveryCine e encontre sua próxima história favorita.</p><div className="feature-watermark">01</div></article><article className="feature-card"><div className="feature-icon blue"><Clapperboard size={19}/></div><span>02 — ASSISTA</span><h3>Do seu jeito</h3><p>Tenha uma experiência prática no seu dispositivo Android.</p><div className="feature-watermark">02</div></article><article className="feature-card"><div className="feature-icon gold"><Crown size={19}/></div><span>03 — ESCOLHA</span><h3>Planos para você</h3><p>Conta Normal ou Pro: seu acesso é administrado com cuidado.</p><div className="feature-watermark">03</div></article></div></section>
      <section className="site-plan-section" id="planos"><div className="site-section-kicker"><span/> ESCOLHA SEU ACESSO</div><div className="plan-title-row"><div><h2>Uma conta para cada<br/><em>jeito de aproveitar.</em></h2><p>Consulte a disponibilidade dos planos no app oficial.</p></div><a href={downloadUrl} target="_blank" rel="noreferrer" className="plan-availability">Ver no EveryCine <ArrowUpRight size={14}/></a></div><div className="public-plans"><article className="public-plan"><div className="feature-icon blue"><Film size={19}/></div><span className="site-plan-tag">PARA COMEÇAR</span><h3>Normal</h3><p>Seu acesso ao EveryCine para descobrir filmes e séries.</p><a href={apkDownloadUrl} target="_blank" rel="noreferrer">Baixar o app <ArrowUpRight size={14}/></a></article><article className="public-plan public-plan-pro"><div className="feature-icon gold"><Crown size={19}/></div><span className="site-plan-tag">EXPERIÊNCIA PREMIUM</span><h3>Pro</h3><p>Uma opção premium para quem quer aproveitar ainda mais.</p><a href={apkDownloadUrl} target="_blank" rel="noreferrer">Baixar o app <ArrowUpRight size={14}/></a><span className="pro-corner">PRO</span></article></div></section>
      <section className="site-download-section" id="sobre"><div className="download-art"><div className="phone-frame"><div className="phone-screen"><span className="phone-brand">every<span>cine</span></span><div className="phone-feature-art"><Film size={24}/><span>AGORA NO EVERYCINE</span><b>O próximo<br/>favorito.</b></div><div className="phone-skeleton"><i/><i/><i/></div><div className="phone-tabs"><span>⌂</span><span>⌕</span><span>◉</span></div></div></div><div className="phone-orbit orbit-one"/><div className="phone-orbit orbit-two"/></div><div className="download-copy"><div className="site-section-kicker"><span/> EVERYCINE NO ANDROID</div><h2>Seu próximo<br/>play está <em>perto.</em></h2><p>Baixe o APK direto e descubra tudo o que o EveryCine preparou para você.</p><a className="button button-primary hero-download" href={apkDownloadUrl} target="_blank" rel="noreferrer"><ArrowDownToLine size={17}/> Baixar APK para Android <ArrowUpRight size={15}/></a><small>Download direto do aplicativo EveryCine para Android</small></div></section>
    </main><footer className="site-footer"><a className="site-brand" href="#inicio"><span className="brand-icon"><Clapperboard size={17}/></span><span>every<span className="brand-light">cine</span></span></a><span>© {new Date().getFullYear()} EveryCine. Todos os direitos reservados.</span><div><a href="/admin">Acesso administrativo</a><a href={downloadUrl} target="_blank" rel="noreferrer">Site oficial <ArrowUpRight size={12}/></a></div></footer>
  </div>
}

function StatCard({ label, value, icon, note, tone }: { label: string; value: number; icon: React.ReactNode; note: string; tone: string }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></div>
}
function MemberView({ account, email }: { account: Account | null; email: string }) {
  return <><section className="member-card"><div className="member-card-top"><div><div className="eyebrow"><span className="eyebrow-dot" />SUA ASSINATURA</div><h2>Seu acesso EveryCine</h2><p>Confira os detalhes da sua conta e plano atual.</p></div><span className={`plan-badge large ${account?.plan || 'normal'}`}><span />Plano {account?.plan === 'pro' ? 'Pro' : 'Normal'}</span></div><div className="member-details"><div><span>Conta</span><strong>{account?.display_name || email}</strong><small>{email}</small></div><div><span>Status</span><strong className={`member-status ${account?.status}`}>{account?.status === 'suspended' ? 'Acesso suspenso' : 'Conta ativa'}</strong></div><div><span>Desde</span><strong>{account?.created_at ? niceDate(account.created_at) : '—'}</strong></div></div>{account?.status === 'suspended' && <div className="suspended-notice"><ShieldAlert size={16} /> Seu acesso está suspenso. Entre em contato com o administrador.</div>}</section><section className="plans-heading"><div><h2>Planos disponíveis</h2><p>O administrador pode alterar seu plano de acesso.</p></div></section><div className="member-plans"><div className={`member-plan-card ${account?.plan === 'normal' ? 'selected' : ''}`}><div className="plan-symbol normal-symbol"><Film size={19} /></div><span className="plan-kicker">ESSENCIAL</span><h3>Normal</h3><p>Acesso ao catálogo e recursos padrão do EveryCine.</p><div className="plan-feature"><Check size={14} />Acesso padrão ao aplicativo</div>{account?.plan === 'normal' ? <button className="button button-current" disabled>Seu plano atual</button> : <div className="plan-admin-only">Alterações de plano feitas pelo administrador</div>}</div><div className={`member-plan-card pro-card ${account?.plan === 'pro' ? 'selected' : ''}`}><div className="plan-symbol pro-symbol"><Crown size={19} /></div><span className="plan-kicker">EXPERIÊNCIA COMPLETA</span><h3>Pro <span className="pro-mini">PRO</span></h3><p>Uma experiência premium para aproveitar ainda mais.</p><div className="plan-feature"><Check size={14} />Acesso premium ao aplicativo</div>{account?.plan === 'pro' ? <button className="button button-current" disabled>Seu plano atual</button> : <div className="plan-admin-only">Fale com o administrador para solicitar o Pro</div>}</div></div><div className="download-banner"><div className="download-icon"><ArrowDownToLine size={19} /></div><div><strong>Tenha o EveryCine sempre com você</strong><span>Baixe o app Android no site oficial.</span></div><a className="button button-primary" href={apkDownloadUrl} target="_blank" rel="noreferrer">Ir para o download <ArrowUpRight size={14} /></a></div></>
}
function LoginScreen({ email, password, setEmail, setPassword, onSubmit, onReset, busy, error, notice }: { email: string; password: string; setEmail: (value: string) => void; setPassword: (value: string) => void; onSubmit: (event: FormEvent) => void; onReset: () => void; busy: boolean; error: string; notice: string }) {
  return <div className="auth-layout"><div className="auth-art"><div className="auth-art-glow" /><div className="auth-brand"><span className="brand-icon"><Clapperboard size={19} /></span><span>every<span className="brand-light">cine</span></span></div><div className="art-copy"><span className="art-kicker"><span /> SEU CINEMA, DO SEU JEITO</span><h1>Histórias que<br />merecem ser<br /><em>vividas.</em></h1><p>Uma experiência de entretenimento completa, com tudo o que você ama.</p></div><div className="art-bottom"><span>EveryCine · Filmes &amp; séries</span><a href={apkDownloadUrl} target="_blank" rel="noreferrer">Baixar o app <ArrowUpRight size={13} /></a></div><div className="poster poster-one"><Film size={17} /></div><div className="poster poster-two"><Clapperboard size={17} /></div><div className="poster poster-three"><Sparkles size={17} /></div></div><div className="auth-panel"><div className="auth-form-wrap"><div className="auth-welcome"><div className="auth-mobile-brand"><span className="brand-icon"><Clapperboard size={19} /></span>every<span className="brand-light">cine</span></div><span className="eyebrow">ÁREA EXCLUSIVA</span><h2>Que bom ter você<br />por aqui.</h2><p>Acesse sua conta para continuar.</p></div>{error && <div className="alert alert-error"><ShieldAlert size={16} />{error}</div>}{notice && <div className="alert alert-success"><Check size={16} />{notice}</div>}<form className="login-form" onSubmit={onSubmit}><label>E-mail<input type="email" required autoComplete="email" placeholder="voce@exemplo.com" value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Senha<input type="password" required autoComplete="current-password" placeholder="Sua senha" value={password} onChange={(event) => setPassword(event.target.value)} /></label><button type="button" className="forgot-link" onClick={onReset} disabled={busy}>Esqueceu sua senha?</button><button className="button button-primary login-button" type="submit" disabled={busy}>{busy && <LoaderCircle className="spin" size={17} />} Entrar na minha conta <ArrowUpRight size={16} /></button></form><div className="login-bottom"><Shield size={14} /> Seus dados estão protegidos com segurança.</div><div className="login-site"><a href="/">Voltar ao site EveryCine <ArrowUpRight size={12} /></a></div></div></div></div>
}
function NewPasswordScreen({ password, setPassword, busy, error, onSubmit }: { password: string; setPassword: (value: string) => void; busy: boolean; error: string; onSubmit: (event: FormEvent) => void }) {
  return <div className="auth-layout"><div className="auth-art"><div className="auth-brand"><span className="brand-icon"><Clapperboard size={19} /></span><span>every<span className="brand-light">cine</span></span></div><div className="art-copy"><span className="art-kicker"><span /> SUA CONTA, SOB SEU CONTROLE</span><h1>Um novo<br />começo, com<br /><em>segurança.</em></h1></div></div><div className="auth-panel"><div className="auth-form-wrap"><div className="auth-welcome"><span className="eyebrow">RECUPERAÇÃO DE ACESSO</span><h2>Crie uma nova senha</h2><p>Use pelo menos 8 caracteres.</p></div>{error && <div className="alert alert-error"><ShieldAlert size={16} />{error}</div>}<form className="login-form" onSubmit={onSubmit}><label>Nova senha<input type="password" required minLength={8} autoComplete="new-password" placeholder="Mínimo de 8 caracteres" value={password} onChange={(event) => setPassword(event.target.value)} /></label><button className="button button-primary login-button" type="submit" disabled={busy}>{busy && <LoaderCircle className="spin" size={17} />} Salvar nova senha <ArrowUpRight size={16} /></button></form></div></div></div>
}
function SetupScreen() {
  return <div className="setup-screen"><div className="setup-card"><div className="brand setup-brand"><span className="brand-icon"><Clapperboard size={19} /></span><span>every<span className="brand-light">cine</span><small>PAINEL DE CONTROLE</small></span></div><div className="setup-symbol"><ShieldAlert size={22} /></div><div className="eyebrow">CONFIGURAÇÃO NECESSÁRIA</div><h1>Conecte seu projeto</h1><p>O painel está pronto. Para ativar login e gerenciamento de contas, conecte-o ao seu projeto Supabase.</p><div className="setup-steps"><div><span>1</span><div><strong>Crie o projeto Supabase</strong><small>Adicione as credenciais ao arquivo <code>.env</code>.</small></div></div><div><span>2</span><div><strong>Configure o banco e funções</strong><small>Siga o guia no README para aplicar o esquema seguro.</small></div></div></div><a className="button button-primary" href={downloadUrl} target="_blank" rel="noreferrer">Visitar EveryCine <ArrowUpRight size={15} /></a><p className="setup-hint">Precisa de ajuda? Consulte o README.md do projeto.</p></div></div>
}
