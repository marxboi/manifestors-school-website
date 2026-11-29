import { ArrowRight, Award, BookOpenCheck } from "lucide-react";
import { school } from "@/data/school";
export default function Hero() {
  return (
    <section className="hero" id="home">
      <div className="hero-image" />
      <div className="hero-shade" />
      <div className="container hero-content">
        <div className="eyebrow">
          <span /> WELCOME TO {school.name.toUpperCase()}
        </div>
        <p className="hero-motto">{school.motto}</p>
        <h1>
          Growing minds.
          <br />
          <em>Preparing tomorrow’s leaders.</em>
        </h1>
        <p className="hero-description">
          A learning community committed to raising responsible, confident
          children through quality and affordable education, practical life
          skills and excellent care.
        </p>
        <div className="hero-actions">
          <a className="btn btn-gold" href="#about">
            Discover our school <ArrowRight size={17} />
          </a>
          <a className="btn btn-outline" href="#contact">
            Admission enquiries
          </a>
        </div>
        <div className="hero-proof">
          <span>
            <Award size={17} />
            {school.motto}
          </span>
          <span>
            <BookOpenCheck size={17} />
            {school.descriptor}
          </span>
        </div>
      </div>
      <div className="hero-stamp">
        <strong>MS</strong>
        <span>
          MANIFESTORS
          <br />
          SCHOOL
        </span>
      </div>
    </section>
  );
}
