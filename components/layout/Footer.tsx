import Brand from "@/components/layout/Brand";
import { school } from "@/data/school";
export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <Brand inverse />
        <p>{school.motto} — Learning today, leading tomorrow.</p>
        <span>
          © {new Date().getFullYear()} {school.name}. All rights reserved.
        </span>
      </div>
    </footer>
  );
}
