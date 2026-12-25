import type { Account } from '../hooks/useAccount';
import EcosystemInvestmentPage from './EcosystemInvestmentPage';

interface VinhomesProjectsPageProps {
  account: Account;
  onBack: () => void;
  onOpenContracts: () => void;
  onOpenChat?: (initialText?: string) => void;
  onNotify: (text: string) => void;
}

export default function VinhomesProjectsPage({
  account,
  onBack,
  onOpenContracts,
  onOpenChat,
  onNotify,
}: VinhomesProjectsPageProps) {
  return (
    <EcosystemInvestmentPage
      brand="Vinhomes"
      account={account}
      onBack={onBack}
      onOpenContracts={onOpenContracts}
      onOpenChat={onOpenChat}
      onNotify={onNotify}
    />
  );
}
