import Image from "next/image";
import { GraduationCap, ChevronRight } from "lucide-react";
import { school } from "@/data/school";
export default function About() {
  return (
    <section className="intro section" id="about">
      <div className="container intro-grid">
        <div className="intro-photo-wrap">
          <Image
            src="/images/school-building.jpg"
            alt="Current exterior photograph of Manifestors School"
            className="intro-photo"
            width={900}
            height={1200}
          />
          <div className="photo-caption">
            <span className="caption-icon">
              <GraduationCap size={22} />
            </span>
            <span>
              <b>{school.motto}</b>
              <small>Every learner matters</small>
            </span>
          </div>
        </div>
        <div className="intro-copy">
          <div className="section-kicker">ABOUT MANIFESTORS</div>
          <h2>
            Education with purpose.
            <br />
            <em>Character for life.</em>
          </h2>
          <p className="lead">
            At {school.name}, the goal is to raise today’s children to become
            tomorrow’s responsible leaders.
          </p>
          <p>
            Through quality and affordable education, life skills and a
            commitment to excellent attention, the school seeks to help children
            develop the knowledge, values and confidence they need to make a
            positive difference.
          </p>
          <a className="text-link" href="#mission-vision">
            Discover what guides us <ChevronRight size={17} />
          </a>
        </div>
      </div>
    </section>
  );
}
