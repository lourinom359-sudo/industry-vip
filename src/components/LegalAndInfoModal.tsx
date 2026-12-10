import { ArrowLeft } from 'lucide-react';
import type { AppRoute, LanguageCode } from '../types/industry';

interface LegalAndInfoPageProps {
  page: Extract<AppRoute, 'about' | 'help' | 'terms' | 'privacy'>;
  lang: LanguageCode;
  onBack: () => void;
  onGoSupport: () => void;
}

export function LegalAndInfoPage({
  page,
  lang,
  onBack,
  onGoSupport,
}: LegalAndInfoPageProps) {
  const isPt = lang === 'pt';

  const contentMap = {
    about: {
      title: isPt ? 'Sobre a INDUSTRY VIP' : 'About INDUSTRY VIP',
      subtitle: isPt
        ? 'Gestão Internacional de Maquinaria e Operações Industriais'
        : 'International Industrial Machinery & Asset Leasing Management',
      sections: isPt
        ? [
            {
              heading: '01. Missão Corporativa',
              text: 'A INDUSTRY VIP dedica-se à aquisição, manutenção técnica e locação operacional de máquinas industriais, centros CNC, prensas hidráulicas, sistemas de embalagem e equipamentos de produção contínua.',
            },
            {
              heading: '02. Modelo Operacional Transparente',
              text: 'Cada série VIP apresentada no catálogo corresponde a classes de equipamentos industriais alocados a parceiros de manufatura. Os resultados financeiros distribuídos aos participantes dependem exclusivamente de receitas reais de aluguer comprovadas e contratos verificados.',
            },
            {
              heading: '03. Conformidade e Auditoria',
              text: 'Todas as movimentações financeiras, confirmações de depósito, pedidos de levantamento e atribuições de contrato ficam registadas em trilhos imutáveis de auditoria com validação administrativa rigorosa.',
            },
          ]
        : [
            {
              heading: '01. Corporate Mission',
              text: 'INDUSTRY VIP specializes in the procurement, maintenance, and operational leasing of industrial machinery, CNC machining centers, hydraulic presses, packaging lines, and continuous production equipment.',
            },
            {
              heading: '02. Transparent Operating Model',
              text: 'Each VIP catalog tier maps to industrial machinery classes deployed across manufacturing partners. Participant payouts depend strictly on verified real leasing revenues and approved contracts.',
            },
            {
              heading: '03. Compliance & Auditing',
              text: 'All financial entries, deposit validations, withdrawal settlements, and contract assignments are recorded in immutable audit trails with administrative oversight.',
            },
          ],
    },
    help: {
      title: isPt ? 'Centro de Ajuda e Perguntas Frequentes' : 'Help Center & FAQ',
      subtitle: isPt
        ? 'Orientações sobre depósitos, contratos de aluguer, levantamentos e segurança de conta.'
        : 'Guidance on deposits, leasing contracts, withdrawals, and account security.',
      sections: isPt
        ? [
            {
              heading: 'Como são confirmados os depósitos?',
              text: 'Após submeter um pedido de depósito com a referência da transação e método autorizado (M-Pesa, e-Mola, Transferência Bancária ou Gateway), o saldo só é creditado após notificação verificada do provedor de pagamento ou validação administrativa segura.',
            },
            {
              heading: 'As receitas diárias são garantidas?',
              text: 'Não. Os valores indicados no catálogo são projeções comerciais estimadas para 60 dias. A ativação e liquidação de pagamentos dependem de receitas reais de locação, contratos comprovados e disponibilidade financeira.',
            },
            {
              heading: 'Como funciona o limite de 30 unidades do VIP Especial?',
              text: 'O módulo VIP Especial dispõe de apenas 30 unidades alocadas. Cada contratação válida reduz automaticamente 1 unidade em base de dados transacional. Ao atingir 0 unidades, o sistema bloqueia novas compras.',
            },
            {
              heading: 'Quais os prazos para levantamentos?',
              text: 'Só é possível solicitar levantamentos até ao montante do saldo disponível. O pedido passa pelos estados Pendente, Aprovado e Pago (ou Rejeitado com restituição integral ao saldo).',
            },
          ]
        : [
            {
              heading: 'How are deposits confirmed?',
              text: 'After submitting a deposit intent with a valid transaction reference, funds are credited only upon verified provider notification or secure administrative audit.',
            },
            {
              heading: 'Are projected daily revenues guaranteed?',
              text: 'No. Values shown in the catalog are commercial projections over 60-day terms. Payout activation depends on real rental revenues, verified contracts, and financial availability.',
            },
            {
              heading: 'How does the 30-unit limit on VIP Especial work?',
              text: 'VIP Especial has a hard cap of 30 units. Every valid purchase atomically decrements 1 unit in Firestore. Once availability reaches 0, further purchases are blocked.',
            },
            {
              heading: 'How do withdrawals work?',
              text: 'Withdrawals are capped strictly at your available balance and move through Pending, Approved, Paid, or Rejected (with immediate balance refund).',
            },
          ],
    },
    terms: {
      title: isPt ? 'Termos e Condições de Utilização' : 'Terms & Conditions of Use',
      subtitle: isPt
        ? 'Condições contratuais aplicáveis aos utilizadores da plataforma INDUSTRY VIP.'
        : 'Contractual terms governing participation on the INDUSTRY VIP platform.',
      sections: isPt
        ? [
            {
              heading: '1. Natureza dos Contratos e Projeções Comerciais',
              text: 'Os valores de receita diária apresentados no catálogo VIP (VIP Especial e VIP 1 a VIP 6) são projeções comerciais de referência e não constituem promessa ou garantia de rendimento fixo. A ativação e o pagamento de receitas dependem de receitas reais de aluguer industrial, contratos comprovados, disponibilidade financeira da operação e cumprimento das condições contratuais aprovadas.',
            },
            {
              heading: '2. Elegibilidade e Segurança da Conta',
              text: 'Cada utilizador é responsável pela veracidade dos dados fornecidos no registo e pela confidencialidade das suas credenciais. Contas duplicadas, manipulação de referências de pagamento ou tentativas de adulteração de saldo resultam em suspensão imediata.',
            },
            {
              heading: '3. Depósitos, Compras e Levantamentos',
              text: 'Nenhum saldo é creditado sem validação verificada do provedor ou aprovação administrativa. Os levantamentos não podem exceder o saldo efetivamente disponível na conta.',
            },
          ]
        : [
            {
              heading: '1. Nature of Contracts & Commercial Projections',
              text: 'Daily revenue values displayed in the VIP catalog are commercial projections and not fixed return guarantees. Payout activation depends on verified real industrial leasing revenues, proven contracts, and financial availability.',
            },
            {
              heading: '2. Account Eligibility & Security',
              text: 'Users must provide accurate registration data and safeguard their credentials. Duplicate accounts, fabricated payment references, or balance tampering attempts result in immediate suspension.',
            },
            {
              heading: '3. Deposits, Purchases & Withdrawals',
              text: 'Balances are credited strictly upon verified provider confirmation or admin validation. Withdrawals may never exceed available confirmed balance.',
            },
          ],
    },
    privacy: {
      title: isPt ? 'Política de Privacidade e Proteção de Dados' : 'Privacy & Data Protection Policy',
      subtitle: isPt
        ? 'Tratamento rigoroso de dados pessoais e registos financeiros.'
        : 'Strict handling of personal data and financial records.',
      sections: isPt
        ? [
            {
              heading: '1. Recolha e Isolamento de Dados Pessoais',
              text: 'Recolhemos apenas o nome, e-mail, número de telefone, país e identificadores operacionais necessários à gestão da conta, validação financeira e cumprimento legal. Os dados pessoais são isolados por regras de acesso que impedem a leitura por outros utilizadores.',
            },
            {
              heading: '2. Segurança e Registos de Auditoria',
              text: 'A autenticação é assegurada via Firebase Authentication e todas as alterações de estado financeiro geram registos de auditoria assinados no servidor.',
            },
            {
              heading: '3. Direitos do Titular',
              text: 'Pode consultar, atualizar os seus dados de perfil ou solicitar esclarecimentos através da área de Suporte na sua conta.',
            },
          ]
        : [
            {
              heading: '1. Collection & Isolation of Personal Data',
              text: 'We collect only the name, email, phone number, country, and operational identifiers needed for account management and financial compliance. Personal data is isolated by strict security rules.',
            },
            {
              heading: '2. Security & Audit Trails',
              text: 'Authentication is powered by Firebase Authentication and every financial state change produces server-signed audit records.',
            },
            {
              heading: '3. User Rights',
              text: 'You may review and update your profile details or contact Support directly from your account dashboard.',
            },
          ],
    },
  };

  const doc = contentMap[page];

  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] px-4 sm:px-6 py-8 pb-24 md:pb-12">
      <div className="max-w-4xl mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#1E4E75] hover:text-[#0F2744] mb-5"
        >
          <ArrowLeft className="w-4 h-4" />
          {isPt ? 'Voltar' : 'Back'}
        </button>

        <div className="bg-white border border-[#C6E1EE] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#CBE5F2] pb-5">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#0F2744] tracking-tight">
              {doc.title}
            </h1>
            <p className="text-sm text-slate-600 mt-2">{doc.subtitle}</p>
          </div>

          <div className="space-y-6">
            {doc.sections.map((sec) => (
              <section key={sec.heading} className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#0F2744]">{sec.heading}</h2>
                <p className="text-sm leading-relaxed text-slate-600">{sec.text}</p>
              </section>
            ))}
          </div>

          <div className="pt-4 border-t border-[#CBE5F2] flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              INDUSTRY VIP · {isPt ? 'Invista • Ganhe • Cresça' : 'Invest • Earn • Grow'}
            </p>
            <button
              type="button"
              onClick={onGoSupport}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2B7A96] rounded-xl hover:bg-[#1E5E76] transition-colors"
            >
              {isPt ? 'Abrir pedido de suporte' : 'Open support ticket'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
