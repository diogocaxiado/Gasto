import { ShieldCheck, X } from 'lucide-react';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PrivacyModal({ isOpen, onClose }: PrivacyModalProps) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-sheet privacy-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="privacy-modal-title">
            <ShieldCheck size={20} className="privacy-icon" />
            <h3>Política de Privacidade</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        <div className="privacy-content">
          <section>
            <h4>1. Armazenamento e Privacidade</h4>
            <p>
              O aplicativo <strong>Gasto — Controle Financeiro</strong> não possui servidor próprio
              e não coleta, vende ou compartilha seus dados financeiros com terceiros. Todos os
              lançamentos (entradas, gastos mensais, gastos ocasionais e cartões) ficam salvos
              localmente no seu navegador (<code>localStorage</code> e <code>IndexedDB</code>).
            </p>
          </section>

          <section>
            <h4>2. Uso da Conta Google e Google Drive</h4>
            <p>
              Quando você opta por conectar sua conta Google, o aplicativo solicita exclusivamente:
            </p>
            <ul>
              <li>
                <strong>Google Drive (<code>drive.appdata</code>)</strong>: usado apenas para salvar
                e restaurar o arquivo de backup dos seus lançamentos na pasta privada e oculta do
                próprio aplicativo dentro do seu Google Drive. O app não lê, modifica ou acessa
                outros arquivos do seu Drive.
              </li>
              <li>
                <strong>Nome, e-mail e foto de perfil</strong>: usados apenas para exibir na
                interface qual conta Google está conectada no momento.
              </li>
            </ul>
          </section>

          <section>
            <h4>3. Remoção e Controle dos Dados</h4>
            <p>
              Você pode desconectar sua conta Google a qualquer momento dentro do próprio aplicativo
              (limpando os dados locais do navegador) e revogar o acesso do app nas configurações de
              segurança da sua conta Google.
            </p>
          </section>
        </div>

        <button type="button" className="submit-btn" onClick={onClose}>
          Entendi
        </button>
      </div>
    </div>
  );
}
