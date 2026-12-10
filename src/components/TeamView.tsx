import { Award, Check, Copy, Headphones, Users } from 'lucide-react';
import { useState } from 'react';
import type { LanguageCode, TeamMemberRecord, UserAccount } from '../types/industry';

interface TeamViewProps {
  user: UserAccount;
  team: TeamMemberRecord[];
  lang: LanguageCode;
  onGoSupport: () => void;
}

export function TeamView({ user, team, lang, onGoSupport }: TeamViewProps) {
  const isPt = lang === 'pt';
  const [copiedKey, setCopiedKey] = useState<'code' | 'url' | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<1 | 2 | 3>(1);

  const inviteUrl = `${window.location.origin}/?ref=${user.referralCode}`;

  function handleCopy(key: 'code' | 'url', text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  const level1Members = team.filter((m) => !m.level || m.level === 1);
  const level2Members = team.filter((m) => m.level === 2);
  const level3Members = team.filter((m) => m.level === 3);

  const sumRevenue = (members: TeamMemberRecord[]) =>
    members.reduce((acc, m) => acc + (m.realizedContribution || 0), 0);

  const levelCards: {
    id: 1 | 2 | 3;
    level: string;
    count: number;
    revenue: number;
    gradient: string;
  }[] = [
    {
      id: 1,
      level: isPt ? 'Nível 1' : 'Level 1',
      count: level1Members.length,
      revenue: sumRevenue(level1Members),
      gradient: 'from-[#6ED3B7] to-[#2B8A9C]',
    },
    {
      id: 2,
      level: isPt ? 'Nível 2' : 'Level 2',
      count: level2Members.length,
      revenue: sumRevenue(level2Members),
      gradient: 'from-[#F6C89F] to-[#8C70B8]',
    },
    {
      id: 3,
      level: isPt ? 'Nível 3' : 'Level 3',
      count: level3Members.length,
      revenue: sumRevenue(level3Members),
      gradient: 'from-[#E85D75] to-[#4A3C9E]',
    },
  ];

  const activeLevelMembers =
    selectedLevel === 1 ? level1Members : selectedLevel === 2 ? level2Members : level3Members;

  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
      <div className="bg-gradient-to-r from-[#0E3A68] to-[#2B7A96] text-white px-4 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-2.5">
          <Users className="w-5 h-5 text-sky-200" />
          <h1 className="font-editorial text-lg sm:text-xl font-bold">
            {isPt ? 'Meu time' : 'My Team'}
          </h1>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-4 space-y-4">
        {/* Invite Card matching Screenshot 150256 */}
        <div className="bg-[#F4DF9B] border border-[#E2C878] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-editorial text-xs text-[#5C4A17]">
                {isPt ? 'Meu código de convite' : 'My invite code'}
              </p>
              <p className="font-editorial text-lg font-bold text-[#0F2744] tracking-wide">
                {user.referralCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('code', user.referralCode)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#0F2744] text-white hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedKey === 'code' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'code' ? (isPt ? 'Copiado' : 'Copied') : isPt ? 'Copiar' : 'Copy'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E2C878]">
            <div className="min-w-0 flex-1">
              <p className="font-editorial text-xs text-[#5C4A17]">
                {isPt ? 'Enviar código de convite para amigos' : 'Invite link for friends'}
              </p>
              <p className="text-xs font-editorial text-[#0F2744] truncate">{inviteUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('url', inviteUrl)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#0F2744] text-white hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'url' ? (isPt ? 'Copiado' : 'Copied') : isPt ? 'Copiar' : 'Copy'}
            </button>
          </div>
        </div>

        {/* 3-Column Level Cards matching Screenshot 150256 (Real verified metrics only) */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          {levelCards.map((card) => {
            const isSelected = selectedLevel === card.id;
            return (
              <div
                key={card.level}
                className={`bg-gradient-to-b ${card.gradient} text-white rounded-2xl p-3 sm:p-4 flex flex-col justify-between items-center text-center space-y-3 transition-shadow ${
                  isSelected ? 'ring-2 ring-[#0F2744] shadow-md' : ''
                }`}
              >
                <div className="flex items-center gap-1 text-xs sm:text-sm font-editorial font-bold">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>{card.level}</span>
                </div>

                <div className="w-full bg-white/15 rounded-xl py-2.5 px-2 space-y-2 text-[11px] sm:text-xs font-editorial">
                  <div>
                    <p className="opacity-90">{isPt ? 'Receita total' : 'Realized'}</p>
                    <p className="font-editorial font-bold text-sm tabular-nums">{card.revenue.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="opacity-90">{isPt ? 'Número total de pessoas' : 'Total members'}</p>
                    <p className="font-editorial font-bold text-sm tabular-nums">{card.count}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedLevel(card.id)}
                  className="w-full py-1.5 rounded-full bg-gradient-to-r from-[#D99B38] to-[#B67B1D] text-white text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  Details
                </button>
              </div>
            );
          })}
        </div>

        {/* Real Team Members Roster for Selected Level */}
        <div className="bg-white border border-[#C6E1EE] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#CBE5F2] flex items-center justify-between">
            <h2 className="font-editorial text-sm font-bold text-[#0F2744]">
              {isPt
                ? `Membros registados — Nível ${selectedLevel}`
                : `Registered Team Members — Level ${selectedLevel}`}
            </h2>
            <span className="text-xs font-editorial text-slate-500 tabular-nums">
              {activeLevelMembers.length}
            </span>
          </div>

          {activeLevelMembers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {isPt
                ? `Ainda não existem participantes registados no Nível ${selectedLevel}.`
                : `No members registered in Level ${selectedLevel} yet.`}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#CBE5F2] bg-[#F2F9FC] text-xs font-semibold text-[#0F2744]">
                    <th className="py-3 px-4">{isPt ? 'Participante' : 'Member'}</th>
                    <th className="py-3 px-4">{isPt ? 'Código usado' : 'Code used'}</th>
                    <th className="py-3 px-4">{isPt ? 'Estado' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{isPt ? 'Data de adesão' : 'Joined'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {activeLevelMembers.map((member) => (
                    <tr key={member.id}>
                      <td className="py-3 px-4 font-medium text-[#0F2744]">
                        {member.memberDisplayName}
                      </td>
                      <td className="py-3 px-4 font-editorial text-xs text-slate-600">
                        {member.referredCode}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#15803D]">
                        {member.status === 'active'
                          ? isPt
                            ? 'Ativo'
                            : 'Active'
                          : isPt
                          ? 'Pendente'
                          : 'Pending'}
                      </td>
                      <td className="py-3 px-4 text-right font-editorial text-xs text-slate-500 tabular-nums">
                        {typeof member.joinedAt === 'string'
                          ? new Date(member.joinedAt).toLocaleDateString('pt-PT')
                          : member.joinedAt?.toDate
                          ? member.joinedAt.toDate().toLocaleDateString('pt-PT')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Floating Customer Support Button matching Screenshot 150256 */}
      <button
        type="button"
        onClick={onGoSupport}
        aria-label={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        title={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        className="fixed bottom-20 md:bottom-6 right-4 z-30 w-12 h-12 rounded-full bg-white border-2 border-[#2B7A96] shadow-md flex items-center justify-center text-[#103D6E] hover:bg-[#DCEFF7] transition-colors cursor-pointer"
      >
        <Headphones className="w-5 h-5" />
      </button>
    </div>
  );
}
