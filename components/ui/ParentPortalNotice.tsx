import { ArrowRight, ShieldCheck, X } from "lucide-react";
type Props = { onClose: () => void };
export default function ParentPortalNotice({ onClose }: Props) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="notice-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="portal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          <X />
        </button>
        <div className="modal-icon">
          <ShieldCheck />
        </div>
        <h2 id="portal-title">Parent Portal</h2>
        <p>
          The parent portal is planned for the next development phase. Secure
          parent accounts, student records and result access will be activated
          after the school approves the system.
        </p>
        <button className="btn btn-gold" onClick={onClose}>
          Continue exploring <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
