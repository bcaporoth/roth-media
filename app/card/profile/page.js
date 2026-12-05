import LegalPage from "../../../components/LegalPage";
import CardProfileForm from "../../../components/CardProfileForm";
import "../../theme/walkin.css";

export const metadata = { title: "Create your profile", robots: { index: false } };

// /card → "Create my profile" (2026-12-05). Someone who scanned Brandon's
// card QR types their own details and lands in Studio → Clients.
export default function CardProfilePage() {
  return (
    <LegalPage kick="Roth Media" title="Create your profile." updated="" plain>
      <CardProfileForm />
    </LegalPage>
  );
}
