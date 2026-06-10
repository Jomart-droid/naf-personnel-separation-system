import React from 'react';
import {
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Activity,
  Users,
  FileCheck2,
  RadioTower,
  ClipboardCheck,
  SearchCheck,
  Award,
  BellRing,
  Plane,
  HeartHandshake,
  UserRoundCheck,
} from 'lucide-react';
import nafLogo from '../assets/naf-logo.png';

const portalCards = [
  {
    title: 'Retiring Personnel',
    text: 'Create or continue a normal retirement/separation application.',
    href: '/create-user?type=retiring',
    icon: <UserRoundCheck />,
    tone: 'gold',
  },
  {
    title: 'Next of Kin / Deceased Claim',
    text: 'Create a claim account for a deceased personnel case.',
    href: '/create-user?type=nok',
    icon: <HeartHandshake />,
    tone: 'green',
  },
  {
    title: 'Applicant Login',
    text: 'Login to continue an existing retirement or NOK claim.',
    href: '/login',
    icon: <Users />,
    tone: 'blue',
  },
];

const processSteps = [
  { icon: <ClipboardCheck />, title: 'Submit', text: 'Applicant or NOK submits the required form and documents.' },
  { icon: <SearchCheck />, title: 'Review', text: 'PMG, PAG and PIG work on their assigned records.' },
  { icon: <ShieldCheck />, title: 'Verify', text: 'Each office records its own decision and queries.' },
  { icon: <Award />, title: 'Documents', text: 'Approved documents are generated for review or collection.' },
  { icon: <BellRing />, title: 'Notice', text: 'Applicant receives status updates and collection notice.' },
];

const trustItems = [
  { icon: <ShieldCheck />, title: 'Secure', text: 'Role-based access' },
  { icon: <Activity />, title: 'Tracked', text: 'Case movement visible' },
  { icon: <Users />, title: 'Departmental', text: 'PMG, PAG and PIG desks' },
  { icon: <FileCheck2 />, title: 'Auditable', text: 'Action history kept' },
];

export default function LandingPage() {
  return (
    <main className="sleek-landing min-h-screen overflow-hidden bg-[#050b14] text-white">
      <Hero />
      <TrustStrip />
      <ProcessSection />
      <RoleAccessSection />
      <Footer />
    </main>
  );
}

function Hero() {
  return (
    <section className="landing-hero relative overflow-hidden px-5 py-6 sm:px-8 lg:px-12">
      <div className="landing-watermark" aria-hidden="true" />
      <div className="hero-orb hero-orb-one" />
      <div className="hero-orb hero-orb-two" />
      <div className="relative z-10 mx-auto max-w-7xl">
        <nav className="flex items-center justify-between gap-4 rounded-[1.75rem] border border-white/10 bg-white/[0.04] px-4 py-3 shadow-2xl shadow-black/30 backdrop-blur-xl sm:px-6">
          <a href="/" className="flex items-center gap-3">
            <img src={nafLogo} alt="NAF logo" className="h-14 w-14 object-contain sm:h-16 sm:w-16" />
            <div>
              <h1 className="text-2xl font-black leading-none tracking-tight sm:text-3xl">NAF</h1>
              <p className="mt-1 text-xs font-bold uppercase tracking-[0.16em] text-white/70 sm:text-sm">Personnel Separation System</p>
            </div>
          </a>
          <div className="flex items-center gap-3">
            <a href="/login" className="hidden rounded-2xl border border-white/15 px-5 py-3 text-sm font-black text-white transition hover:bg-white/10 sm:inline-flex">Login</a>
            <a href="#access" className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 px-5 py-3 text-sm font-black text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-110 sm:px-6">
              Start <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </nav>

        <div className="grid min-h-[650px] items-center gap-12 py-16 lg:grid-cols-[0.95fr_1.05fr] lg:py-20">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-300/10 px-4 py-2 text-xs font-black uppercase tracking-[0.22em] text-amber-200">
              <ShieldCheck className="h-4 w-4" /> Secure • Departmental • Auditable
            </div>
            <h2 className="mt-8 text-5xl font-black leading-[1.03] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
              Personnel separation and NOK claims in one <span className="gold-text">controlled portal</span>
            </h2>
            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-200/90">
              Select the correct entry point before creating an account.
            </p>

            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <a href="#access" className="inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 px-8 py-4 font-black text-slate-950 shadow-2xl shadow-amber-500/20 transition hover:-translate-y-0.5 hover:brightness-110">
                Choose Application Type <ArrowRight className="h-5 w-5" />
              </a>
              <a href="/login" className="inline-flex items-center justify-center gap-3 rounded-2xl border border-amber-300/35 bg-white/[0.03] px-8 py-4 font-black text-white transition hover:-translate-y-0.5 hover:bg-white/10">
                Login <ChevronDown className="h-5 w-5" />
              </a>
            </div>

            <div className="mt-12 grid grid-cols-2 gap-5 sm:flex sm:flex-wrap">
              <MiniStat title="PMG" text="Form 9B & certificates" />
              <MiniStat title="PAG" text="Finance & benefits" />
              <MiniStat title="PIG" text="Retirement ID" />
            </div>
          </div>

          <div className="relative hidden min-h-[520px] lg:block">
            <div className="fighter-frame absolute inset-y-8 right-0 w-full rounded-[3rem] border border-white/10 bg-white/[0.035] shadow-2xl shadow-black/40 backdrop-blur-md">
              <div className="absolute inset-10 rounded-[2.5rem] border border-amber-300/10" />
              <div className="absolute left-1/2 top-1/2 h-[430px] w-[430px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-100/10 blur-3xl" />
              <div className="absolute left-1/2 top-[47%] -translate-x-1/2 -translate-y-1/2 text-slate-100/90">
                <Plane className="h-[360px] w-[360px] rotate-[-2deg] drop-shadow-[0_35px_45px_rgba(0,0,0,0.6)]" strokeWidth={1.2} />
              </div>
              <div className="absolute bottom-20 left-14 right-14 h-[2px] bg-gradient-to-r from-transparent via-amber-300/40 to-transparent" />
              <div className="absolute bottom-28 left-1/2 h-56 w-[2px] -translate-x-1/2 bg-gradient-to-b from-amber-300/30 to-transparent" />
              <div className="absolute right-8 top-1/2 flex -translate-y-1/2 flex-col gap-3">
                {[0, 1, 2, 3].map((item) => <span key={item} className={`h-2 w-2 rounded-full ${item === 0 ? 'bg-amber-400' : 'bg-white/35'}`} />)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function MiniStat({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.045] px-5 py-4 backdrop-blur">
      <p className="text-xl font-black text-white">{title}</p>
      <p className="mt-1 text-sm font-semibold text-slate-300">{text}</p>
    </div>
  );
}

function TrustStrip() {
  return (
    <section className="relative z-20 -mt-12 px-5 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl rounded-[2rem] border border-white/15 bg-white p-5 text-slate-900 shadow-2xl shadow-slate-950/20 lg:p-8">
        <div className="grid gap-4 md:grid-cols-4">
          {trustItems.map((item) => (
            <div key={item.title} className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50 px-5 py-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                {React.cloneElement(item.icon, { className: 'h-6 w-6' })}
              </div>
              <div>
                <h3 className="font-black">{item.title}</h3>
                <p className="mt-1 text-sm font-semibold text-slate-500">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ProcessSection() {
  return (
    <section id="process" className="bg-gradient-to-b from-white to-slate-50 px-5 py-20 text-slate-950 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-black uppercase tracking-[0.28em] text-amber-600">Process</p>
          <h2 className="mt-3 text-4xl font-black tracking-[-0.03em] sm:text-5xl">Separate paths. Clear office responsibilities.</h2>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            Retiring personnel and Next of Kin claims are routed to the correct PMG/PAG/PIG workspaces.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-5">
          {processSteps.map((step, index) => (
            <div key={step.title} className="relative rounded-[1.75rem] border border-slate-200 bg-white p-6 text-center shadow-xl shadow-slate-950/5">
              <span className="absolute -top-3 left-6 rounded-full bg-slate-950 px-3 py-1 text-xs font-black text-white">0{index + 1}</span>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                {React.cloneElement(step.icon, { className: 'h-8 w-8' })}
              </div>
              <h3 className="mt-5 text-lg font-black">{step.title}</h3>
              <p className="mt-3 text-sm font-semibold leading-6 text-slate-500">{step.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function RoleAccessSection() {
  return (
    <section id="access" className="bg-white px-5 pb-20 text-slate-950 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl rounded-[2.5rem] bg-gradient-to-br from-slate-50 to-white p-6 shadow-inner shadow-slate-100 sm:p-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-black uppercase tracking-[0.28em] text-amber-600">Applicant Access</p>
          <h2 className="mt-3 text-4xl font-black tracking-[-0.03em]">Select the correct application type</h2>
          <p className="mx-auto mt-4 max-w-2xl text-slate-600">Use Retiring Personnel for normal separation processing. Use Next of Kin for deceased personnel claims.</p>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-3">
          {portalCards.map((card) => (
            <a key={card.title} href={card.href} className={`role-card role-${card.tone} group rounded-[1.75rem] border border-slate-200 bg-white p-6 shadow-xl shadow-slate-950/5 transition hover:-translate-y-1 hover:shadow-2xl hover:shadow-slate-950/10`}>
              <div className="flex items-start justify-between gap-5">
                <div className="role-icon flex h-14 w-14 items-center justify-center rounded-2xl">
                  {React.cloneElement(card.icon, { className: 'h-7 w-7' })}
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-slate-500 transition group-hover:bg-slate-950 group-hover:text-white">
                  <ArrowRight className="h-5 w-5" />
                </span>
              </div>
              <h3 className="mt-7 text-xl font-black">{card.title}</h3>
              <p className="mt-3 min-h-[72px] text-sm font-semibold leading-6 text-slate-500">{card.text}</p>
              <p className="mt-5 text-sm font-black">Open →</p>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-[#050b14] px-5 py-10 text-white sm:px-8 lg:px-12">
      <div className="landing-footer-watermark" aria-hidden="true" />
      <div className="relative z-10 mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <img src={nafLogo} alt="" className="h-14 w-14 object-contain" />
          <div>
            <h2 className="text-2xl font-black">NAF</h2>
            <p className="text-sm font-bold text-white/60">Personnel Separation System</p>
          </div>
        </div>
        <p className="text-sm font-semibold text-white/50">© 2026 Nigerian Air Force. All rights reserved.</p>
        <p className="text-sm font-semibold text-white/50">Powered by 641 CIS GP</p>
        <div className="flex items-center gap-3 text-sm font-black text-white/70">
          <RadioTower className="h-4 w-4 text-amber-400" /> Secure NAF portal
        </div>
      </div>
    </footer>
  );
}
