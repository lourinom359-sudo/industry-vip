import type { LanguageCode } from '../types/industry';

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    brandSlogan: string;
    nav: {
      home: string;
      products: string;
      team: string;
      wallet: string;
      account: string;
      about: string;
      support: string;
      login: string;
      register: string;
      admin: string;
    };
    hero: {
      eyebrow: string;
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
      accountCta: string;
    };
    sections: {
      aboutTitle: string;
      aboutDesc: string;
      leasingTitle: string;
      leasingDesc: string;
      howTitle: string;
      catalogTitle: string;
      catalogSubtitle: string;
      advantagesTitle: string;
      supportTitle: string;
    };
    disclaimer: {
      title: string;
      body: string;
    };
    auth: {
      loginTitle: string;
      registerTitle: string;
      recoverTitle: string;
      emailLabel: string;
      phoneLabel: string;
      passwordLabel: string;
      confirmPasswordLabel: string;
      fullNameLabel: string;
      countryLabel: string;
      referralLabel: string;
      termsAccept: string;
      submitLogin: string;
      submitRegister: string;
      submitRecover: string;
      googleButton: string;
      forgotPassword: string;
      backToLogin: string;
      verifyBannerTitle: string;
      verifyBannerBody: string;
      resendVerify: string;
      refreshVerify: string;
    };
    wallet: {
      availableBalance: string;
      pendingWithdrawal: string;
      totalDeposited: string;
      totalEarned: string;
      totalWithdrawn: string;
      depositTab: string;
      withdrawTab: string;
      historyTab: string;
    };
  }
> = {
  pt: {
    brandSlogan: 'Invista • Ganhe • Cresça',
    nav: {
      home: 'Início',
      products: 'Produtos',
      team: 'Equipa',
      wallet: 'Carteira',
      account: 'Minha conta',
      about: 'Empresa',
      support: 'Suporte',
      login: 'Iniciar sessão',
      register: 'Registar',
      admin: 'Administração',
    },
    hero: {
      eyebrow: 'Operações Industriais e Locação de Equipamentos',
      title: 'Gestão profissional de aluguer de máquinas e ativos industriais.',
      subtitle:
        'A INDUSTRY VIP estrutura contratos de locação de maquinaria fabril com rastreabilidade operacional, auditoria financeira e acompanhamento em tempo real.',
      primaryCta: 'Explorar Catálogo VIP',
      secondaryCta: 'Iniciar sessão',
      accountCta: 'Aceder à Carteira',
    },
    sections: {
      aboutTitle: 'Sobre a INDUSTRY VIP',
      aboutDesc:
        'Atuamos na aquisição, disponibilização e gestão operacional de maquinaria industrial pesada, linhas de automação e equipamentos de produção para parques fabris internacionais.',
      leasingTitle: 'Como Funciona o Aluguer de Equipamentos',
      leasingDesc:
        'Cada participação selecionada no catálogo corresponde a um equipamento industrial com contrato de locação sujeito a verificação documental, disponibilidade técnica e resultados reais de operação.',
      howTitle: 'Fluxo Operacional da Plataforma',
      catalogTitle: 'Catálogo de Produtos Industriais VIP',
      catalogSubtitle:
        'Valores provisórios de referência para contratos de 60 dias. Todos os pagamentos dependem de receitas reais de aluguer comprovadas.',
      advantagesTitle: 'Vantagens e Condições de Utilização',
      supportTitle: 'Centro de Apoio ao Cliente',
    },
    disclaimer: {
      title: 'Aviso Contratual Importante',
      body: 'Os valores de receita diária apresentados são projeções comerciais e não constituem garantias financeiras. A ativação de pagamentos depende de receitas reais, contratos de aluguer comprovados, disponibilidade financeira e condições contratuais aprovadas.',
    },
    auth: {
      loginTitle: 'Iniciar sessão na INDUSTRY VIP',
      registerTitle: 'Criar conta individual',
      recoverTitle: 'Recuperar palavra-passe',
      emailLabel: 'E-mail',
      phoneLabel: 'Número de telefone',
      passwordLabel: 'Palavra-passe',
      confirmPasswordLabel: 'Confirmar palavra-passe',
      fullNameLabel: 'Nome completo',
      countryLabel: 'País / Região',
      referralLabel: 'Código de convite (opcional)',
      termsAccept: 'Li e aceito os Termos e Condições e a Política de Privacidade da INDUSTRY VIP.',
      submitLogin: 'Entrar na plataforma',
      submitRegister: 'Concluir registo',
      submitRecover: 'Enviar e-mail de recuperação',
      googleButton: 'Continuar com Google',
      forgotPassword: 'Esqueceu-se da palavra-passe?',
      backToLogin: 'Voltar ao login',
      verifyBannerTitle: 'Verificação de e-mail necessária',
      verifyBannerBody:
        'Enviámos uma ligação de confirmação para o seu endereço de e-mail. Confirme a sua conta para desbloquear depósitos, compras e levantamentos.',
      resendVerify: 'Reenviar confirmação',
      refreshVerify: 'Já confirmei o e-mail',
    },
    wallet: {
      availableBalance: 'Saldo disponível',
      pendingWithdrawal: 'Em levantamento pendente',
      totalDeposited: 'Total depositado',
      totalEarned: 'Receitas efetivamente recebidas',
      totalWithdrawn: 'Total levantado',
      depositTab: 'Depósitos',
      withdrawTab: 'Levantamentos',
      historyTab: 'Histórico de operações',
    },
  },
  en: {
    brandSlogan: 'Invest • Earn • Grow',
    nav: {
      home: 'Home',
      products: 'Products',
      team: 'Team',
      wallet: 'Wallet',
      account: 'My Account',
      about: 'Company',
      support: 'Support',
      login: 'Sign in',
      register: 'Register',
      admin: 'Admin',
    },
    hero: {
      eyebrow: 'Industrial Operations & Equipment Leasing',
      title: 'Professional management of industrial machinery leasing and assets.',
      subtitle:
        'INDUSTRY VIP structures industrial equipment leasing contracts with operational traceability, financial auditing, and real-time account oversight.',
      primaryCta: 'Explore VIP Catalog',
      secondaryCta: 'Sign in',
      accountCta: 'Open Wallet',
    },
    sections: {
      aboutTitle: 'About INDUSTRY VIP',
      aboutDesc:
        'We specialize in the procurement, deployment, and operational management of heavy industrial machinery, automation lines, and manufacturing equipment.',
      leasingTitle: 'How Equipment Leasing Works',
      leasingDesc:
        'Each catalog participation maps to industrial machinery operating under lease agreements subject to document verification, asset availability, and real operational results.',
      howTitle: 'Platform Operational Flow',
      catalogTitle: 'VIP Industrial Product Catalog',
      catalogSubtitle:
        'Provisional reference tiers for 60-day contracts. All payouts depend on verified real industrial leasing revenues.',
      advantagesTitle: 'Advantages & Terms of Use',
      supportTitle: 'Customer Support Center',
    },
    disclaimer: {
      title: 'Important Contractual Notice',
      body: 'Projected daily revenue figures are commercial projections and not financial guarantees. Payout activation depends on real revenues, verified leasing contracts, financial availability, and approved contractual terms.',
    },
    auth: {
      loginTitle: 'Sign in to INDUSTRY VIP',
      registerTitle: 'Create individual account',
      recoverTitle: 'Reset password',
      emailLabel: 'Email address',
      phoneLabel: 'Phone number',
      passwordLabel: 'Password',
      confirmPasswordLabel: 'Confirm password',
      fullNameLabel: 'Full name',
      countryLabel: 'Country / Region',
      referralLabel: 'Invitation code (optional)',
      termsAccept: 'I have read and accept the INDUSTRY VIP Terms & Conditions and Privacy Policy.',
      submitLogin: 'Sign in',
      submitRegister: 'Create account',
      submitRecover: 'Send recovery email',
      googleButton: 'Continue with Google',
      forgotPassword: 'Forgot your password?',
      backToLogin: 'Back to sign in',
      verifyBannerTitle: 'Email verification required',
      verifyBannerBody:
        'We sent a verification link to your email address. Please verify your account to enable deposits, purchases, and withdrawals.',
      resendVerify: 'Resend link',
      refreshVerify: 'I have verified my email',
    },
    wallet: {
      availableBalance: 'Available balance',
      pendingWithdrawal: 'Pending withdrawal hold',
      totalDeposited: 'Total deposited',
      totalEarned: 'Realized revenue received',
      totalWithdrawn: 'Total withdrawn',
      depositTab: 'Deposits',
      withdrawTab: 'Withdrawals',
      historyTab: 'Operation history',
    },
  },
};
