import Image from "next/image";
import { school } from "@/data/school";
type Props = { inverse?: boolean; compact?: boolean };
export default function Brand({ inverse = false, compact = false }: Props) {
  return (
    <a
      className={`brand ${inverse ? "brand-inverse" : ""}`}
      href="#home"
      aria-label={`${school.name} home`}
    >
      <span className="brand-mark">
        <Image
          src="/images/manifestors-crest.svg"
          alt="Manifestors School crest"
          width={58}
          height={58}
          priority
        />
      </span>
      {!compact && (
        <span className="brand-copy">
          <strong>{school.shortName}</strong>
          <small>MANIFESTORS SCHOOL</small>
        </span>
      )}
    </a>
  );
}
