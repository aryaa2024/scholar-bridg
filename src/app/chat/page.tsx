'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Bot, ExternalLink, Send, ShieldCheck, UserRound } from 'lucide-react';
import { Badge, PageHeader } from '@/components/ui';
import { useStore } from '@/lib/store';

const SUGGESTIONS = [
  'Apa syarat Beasiswa Cakrawala?',
  'Kapan tenggat beasiswa di Jakarta?',
  'Bagaimana cara daftar dan mengerjakan misi?',
  'Apakah siswa di bawah 18 tahun wajib izin wali?',
];

export default function ChatbotPage() {
  const { currentUser, db, askChatbot } = useStore();
  const router = useRouter();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string; citations: { scholarship_id: string; title: string; official_url: string }[] }[]>([
    { role: 'assistant', content: 'Halo! Saya Asisten Beasiswa Scholar Bridge. Saya menjawab hanya berdasarkan data program yang aktif di platform, lengkap dengan sumbernya. Ada yang ingin ditanyakan?', citations: [] },
  ]);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  if (!currentUser) return null;
  const today = new Date().toISOString().slice(0, 10);
  const used = db.ai_usage[`${currentUser.id}|${today}`] ?? 0;
  const quota = 10 - used;

  const send = (text: string) => {
    const q = text.trim();
    if (!q || quota <= 0) return;
    setInput('');
    const res = askChatbot(q);
    setMessages((prev) => [...prev, { role: 'user', content: q, citations: [] }, { role: 'assistant', content: res.answer, citations: res.citations }]);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Asisten Beasiswa (F09)" subtitle="RAG sederhana dari data program published + sitasi wajib" />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-100 bg-violet-50 p-3 text-xs text-violet-900">
        <span className="flex items-center gap-1.5 font-bold"><ShieldCheck size={15} /> Guardrails: tidak menjanjikan kelulusan, tidak mengarang syarat, di luar konteks diarahkan ke penyedia</span>
        <Badge tone={quota > 0 ? 'blue' : 'red'}>Kuota hari ini: {Math.max(0, quota)}/10 pesan</Badge>
      </div>

      <div className="card flex h-[460px] flex-col !p-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${m.role === 'user' ? 'bg-blue-700 text-white' : 'bg-violet-100 text-violet-700'}`}>
                {m.role === 'user' ? <UserRound size={16} /> : <Bot size={16} />}
              </div>
              <div className={`max-w-[85%] rounded-2xl p-3 text-sm leading-relaxed ${m.role === 'user' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-800'}`}>
                <p className="whitespace-pre-line">{m.content}</p>
                {m.citations.length > 0 && (
                  <div className={`mt-2.5 border-t pt-2 ${m.role === 'user' ? 'border-blue-500' : 'border-slate-200'}`}>
                    <p className={`text-[10px] font-extrabold uppercase tracking-wide ${m.role === 'user' ? 'text-blue-100' : 'text-slate-500'}`}>Sumber Data Program</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {m.citations.map((c) => (
                        <div key={c.scholarship_id} className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${m.role === 'user' ? 'bg-blue-600' : 'bg-white text-blue-700'}`}>
                          <Link href={`/katalog/${c.scholarship_id}`} className="underline">{c.title}</Link>
                          <a href={c.official_url} target="_blank" rel="noreferrer" title="Situs resmi"><ExternalLink size={11} /></a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div className="border-t border-slate-100 p-3">
          <div className="mb-2 flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} disabled={quota <= 0} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700">{s}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
            <input className="input flex-1" placeholder={quota > 0 ? 'Tanyakan syarat, tenggat, atau alur pendaftaran...' : 'Kuota harian habis, coba besok'} value={input} onChange={(e) => setInput(e.target.value)} disabled={quota <= 0} />
            <button type="submit" disabled={quota <= 0} className="btn-primary !px-3.5"><Send size={16} /></button>
          </form>
        </div>
      </div>
    </div>
  );
}
