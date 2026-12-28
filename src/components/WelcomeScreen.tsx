import {
  ArrowRight,
  BellRing,
  CalendarClock,
  Cloud,
  CreditCard,
  FileText,
  HelpCircle,
  PiggyBank,
  ShieldCheck,
  X
} from 'lucide-react';

interface WelcomeScreenProps {
  onStart: () => void;
  onOpenPrivacy: () => void;
  embedded?: boolean;
}

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPrivacy: () => void;
}

export function WelcomeScreen({ onStart, onOpenPrivacy, embedded = false }: WelcomeScreenProps) {
  const content = (
    <>
      <div className="welcome-hero">
        <span className="welcome-logo">G</span>
        <h1>Gasto — Controle Financeiro</h1>
        <p>
          Organize suas finanças do mês de forma simples, leve e direto no celular ou computador,
          sem sincronização com contas bancárias.
        </p>
      </div>

      <div className="welcome-features">
        <div className="welcome-feature">
          <span className="wf-icon icon-monthly">
            <CalendarClock size={18} />
          </span>
          <div>
            <strong>Gastos mensais e ocasionais</strong>
            <p>
              Registre assinaturas, planos fixos (com parcelamento automático para os próximos
              meses) e compras avulsas do dia a dia.
            </p>
          </div>
        </div>

        <div className="welcome-feature">
          <span className="wf-icon icon-balance">
            <PiggyBank size={18} />
          </span>
          <div>
            <strong>Saldo atual e Saldo após gastos</strong>
            <p>
              Marque entradas e gastos como <em>Aguardando / Planejado</em> para enxergar o que
              você tem agora e quanto vai sobrar no fim do mês.
            </p>
          </div>
        </div>

        <div className="welcome-feature">
          <span className="wf-icon icon-card">
            <CreditCard size={18} />
          </span>
          <div>
            <strong>Cartões com fechamento e vencimento</strong>
            <p>
              Cadastre seus cartões (ex.: Cartão virtual, Nubank, Mercado Pago) e receba{' '}
              <BellRing size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
              avisos automáticos quando a fatura fechar ou estiver perto de vencer.
            </p>
          </div>
        </div>

        <div className="welcome-feature">
          <span className="wf-icon icon-statement">
            <FileText size={18} />
          </span>
          <div>
            <strong>Extrato unificado por data</strong>
            <p>
              Acompanhe todas as entradas e saídas juntas na aba <em>Extrato</em>, agrupadas por
              dia e com filtros rápidos.
            </p>
          </div>
        </div>

        <div className="welcome-feature">
          <span className="wf-icon icon-privacy">
            <ShieldCheck size={18} />
          </span>
          <div>
            <strong>Seus dados ficam com você</strong>
            <p>
              Tudo é salvo localmente no navegador e você pode conectar sua conta{' '}
              <Cloud size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
              <strong>Google Drive</strong> (pasta privada do app) ou exportar backup em{' '}
              <code>.json</code>.
            </p>
          </div>
        </div>
      </div>

      <button type="button" className={embedded ? 'submit-btn' : 'welcome-start-btn'} onClick={onStart}>
        <span>{embedded ? 'Entendi' : 'Acessar controle financeiro'}</span>
        {!embedded && <ArrowRight size={18} />}
      </button>

      <button type="button" className="privacy-link-btn" onClick={onOpenPrivacy}>
        <ShieldCheck size={14} />
        <span>Ler Política de Privacidade</span>
      </button>
    </>
  );

  if (embedded) {
    return <div className="welcome-embedded">{content}</div>;
  }

  return (
    <div className="welcome-shell">
      <div className="welcome-card">{content}</div>
    </div>
  );
}

export function HelpModal({ isOpen, onClose, onOpenPrivacy }: HelpModalProps) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="help-modal-title" onClick={onClose}>
      <div className="modal-sheet help-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="privacy-modal-title">
            <HelpCircle size={20} className="privacy-icon" />
            <h3 id="help-modal-title">Como funciona</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <WelcomeScreen embedded onStart={onClose} onOpenPrivacy={onOpenPrivacy} />
      </div>
    </div>
  );
}
