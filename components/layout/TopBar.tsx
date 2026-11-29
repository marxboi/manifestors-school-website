import { MapPin, Phone } from "lucide-react";
import { school } from "@/data/school";
export default function TopBar() {
  return (
    <div className="topbar">
      <div className="container topbar-inner">
        <span>
          <MapPin size={14} />
          {school.location}
        </span>
        <span className="topbar-right">
          <Phone size={14} />
          {school.phone.join("  •  ")}
        </span>
      </div>
    </div>
  );
}
