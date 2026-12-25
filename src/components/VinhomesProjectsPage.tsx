import type { Account } from '../hooks/useAccount';
import EcosystemInvestmentPage from './EcosystemInvestmentPage';

interface VinhomesProjectsPageProps {
  account: Account;
  onBack: () => void;
  onOpenContracts: () => void;
  onNotify: (text: string) => void;
}

export default function VinhomesProjectsPage({
  account,
  onBack,
  onOpenContracts,
  onNotify,
}: VinhomesProjectsPageProps) {
  return (
    <EcosystemInvestmentPage
      brand="Vinhomes"
      account={account}
      onBack={onBack}
      onOpenContracts={onOpenContracts}
      onNotify={onNotify}
    />
  );
}
