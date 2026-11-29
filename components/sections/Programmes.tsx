import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Sparkles,
  School,
} from "lucide-react";
import { school } from "@/data/school";
const icons = [Sparkles, BookOpen, GraduationCap, School];
const descriptions: Record<string, string> = {
  Kindergarten:
    "A gentle beginning focused on early discovery, play, communication and foundational development.",
  Nursery:
    "Supporting young learners as they build confidence, curiosity and essential early learning skills.",
  Basic:
    "Developing strong foundations in literacy, numeracy, creativity, knowledge and positive learning habits.",
  College:
    "Preparing students for the next stage through deeper learning, responsibility and independent thinking.",
};
export default function Programmes() {
  return (
    <section className="programmes section" id="programmes">
      <div className="container">
        <div className="section-heading centered">
          <div className="section-kicker">THE LEARNING JOURNEY</div>
          <h2>
            Strong foundations.
            <br />
            <em>Boundless possibilities.</em>
          </h2>
          <p>
            Learning pathways shown in the school’s supplied exercise-book
            branding.
          </p>
        </div>
        <div className="programme-grid">
          {school.levels.map((title, i) => {
            const Icon = icons[i] || School;
            return (
              <article className="programme-card" key={title}>
                <div className={`card-icon tone-${i % 4}`}>
                  <Icon />
                </div>
                <span className="card-number">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{descriptions[title]}</p>
                <a href="#contact">
                  Enquire about this level <ArrowRight size={15} />
                </a>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
